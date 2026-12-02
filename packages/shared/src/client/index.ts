import { z } from 'zod';
import type { TaskPriority, TaskStatus } from '../constants';
import {
  aiChatRequestSchema,
  createProjectSchema,
  createRevisionItemSchema,
  createRevisionRoundSchema,
  createTaskSchema,
  markNotificationsSchema,
  presignUploadSchema,
  registerDeviceTokenSchema,
  updateProjectSchema,
  updateRevisionDecisionSchema,
  updateRevisionItemSchema,
  updateTaskSchema,
  updateTaskStatusSchema,
} from '../schemas';
import type {
  AiChatDonePayload,
  AiDraftCardDto,
  AiReadCitationDto,
  AttachmentDto,
  DeviceTokenDto,
  MarkNotificationsInput,
  ProjectDto,
  RegisterDeviceTokenInput,
  RevisionItemDto,
  TaskDetailDto,
  TaskDto,
  UpdateProjectInput,
  UpdateRevisionDecisionInput,
  UpdateRevisionItemInput,
  UpdateTaskInput,
  UpdateTaskStatusInput,
} from '../types';
import { createHttpTransport, type WorkloopClientOptions } from './http';
import {
  attachmentDtoSchema,
  createdRevisionRoundResponseSchema,
  deletedIdResponseSchema,
  deviceTokenDtoSchema,
  markNotificationsResponseSchema,
  notificationsListResponseSchema,
  presignDownloadResponseSchema,
  presignUploadResponseSchema,
  projectDtoSchema,
  revokedIdResponseSchema,
  revisionItemDtoSchema,
  revisionRoundSummaryDtoSchema,
  taskDetailDtoSchema,
  taskDtoSchema,
  updateRevisionDecisionResponseSchema,
  updateTaskStatusResponseSchema,
} from './response-schemas';

export * from './http';
export * from './response-schemas';

export interface ListTasksParams {
  status?: TaskStatus;
  projectId?: string;
  tagId?: string;
  priority?: TaskPriority;
  archived?: boolean;
  q?: string;
}

export interface ListNotificationsParams {
  unreadOnly?: boolean;
  limit?: number;
}

export type CreateTaskClientInput = z.input<typeof createTaskSchema>;
export type CreateProjectClientInput = z.input<typeof createProjectSchema>;
export type CreateRevisionRoundClientInput = z.input<typeof createRevisionRoundSchema>;
export type CreateRevisionItemClientInput = z.input<typeof createRevisionItemSchema>;
export type AiChatStreamClientInput = Omit<z.input<typeof aiChatRequestSchema>, 'stream'>;

export type AiChatStreamEvent =
  | { event: 'status'; data: { stage: string; tool?: string; message: string } }
  | { event: 'token'; data: { delta: string } }
  | { event: 'citation'; data: AiReadCitationDto }
  | { event: 'draft_card'; data: AiDraftCardDto }
  | { event: 'done'; data: AiChatDonePayload }
  | { event: 'error'; data: { detail: string } };

const projectListSchema = z.array(projectDtoSchema);
const taskListSchema = z.array(taskDtoSchema);
const revisionRoundSummaryListSchema = z.array(revisionRoundSummaryDtoSchema);
const deviceTokenListSchema = z.array(deviceTokenDtoSchema);

export function createWorkloopClient(options: WorkloopClientOptions = {}) {
  const transport = createHttpTransport(options);

  return {
    request: transport.request,

    tasks: {
      list(params?: ListTasksParams, signal?: AbortSignal): Promise<TaskDto[]> {
        return transport.request('GET', '/api/v1/tasks', {
          query: params
            ? {
                status: params.status,
                projectId: params.projectId,
                tagId: params.tagId,
                priority: params.priority,
                archived: params.archived,
                q: params.q,
              }
            : undefined,
          responseSchema: taskListSchema,
          signal,
        });
      },

      get(id: string, signal?: AbortSignal): Promise<TaskDetailDto> {
        return transport.request('GET', `/api/v1/tasks/${encodeURIComponent(id)}`, {
          responseSchema: taskDetailDtoSchema,
          signal,
        });
      },

      create(input: CreateTaskClientInput, signal?: AbortSignal): Promise<TaskDetailDto> {
        return transport.request('POST', '/api/v1/tasks', {
          body: input,
          inputSchema: createTaskSchema,
          responseSchema: taskDetailDtoSchema,
          signal,
        });
      },

      update(id: string, input: UpdateTaskInput, signal?: AbortSignal): Promise<TaskDetailDto> {
        return transport.request('PATCH', `/api/v1/tasks/${encodeURIComponent(id)}`, {
          body: input,
          inputSchema: updateTaskSchema,
          responseSchema: taskDetailDtoSchema,
          signal,
        });
      },

      updateStatus(id: string, input: UpdateTaskStatusInput, signal?: AbortSignal) {
        return transport.request('PATCH', `/api/v1/tasks/${encodeURIComponent(id)}/status`, {
          body: input,
          inputSchema: updateTaskStatusSchema,
          responseSchema: updateTaskStatusResponseSchema,
          signal,
        });
      },

      delete(id: string, signal?: AbortSignal) {
        return transport.request('DELETE', `/api/v1/tasks/${encodeURIComponent(id)}`, {
          responseSchema: deletedIdResponseSchema,
          signal,
        });
      },
    },

    projects: {
      list(signal?: AbortSignal): Promise<ProjectDto[]> {
        return transport.request('GET', '/api/v1/projects', {
          responseSchema: projectListSchema,
          signal,
        });
      },

      get(id: string, signal?: AbortSignal): Promise<ProjectDto> {
        return transport.request('GET', `/api/v1/projects/${encodeURIComponent(id)}`, {
          responseSchema: projectDtoSchema,
          signal,
        });
      },

      create(input: CreateProjectClientInput, signal?: AbortSignal): Promise<ProjectDto> {
        return transport.request('POST', '/api/v1/projects', {
          body: input,
          inputSchema: createProjectSchema,
          responseSchema: projectDtoSchema,
          signal,
        });
      },

      update(id: string, input: UpdateProjectInput, signal?: AbortSignal): Promise<ProjectDto> {
        return transport.request('PATCH', `/api/v1/projects/${encodeURIComponent(id)}`, {
          body: input,
          inputSchema: updateProjectSchema,
          responseSchema: projectDtoSchema,
          signal,
        });
      },

      delete(id: string, signal?: AbortSignal) {
        return transport.request('DELETE', `/api/v1/projects/${encodeURIComponent(id)}`, {
          responseSchema: deletedIdResponseSchema,
          signal,
        });
      },
    },

    revisions: {
      listRounds(taskId: string, signal?: AbortSignal) {
        return transport.request('GET', `/api/v1/tasks/${encodeURIComponent(taskId)}/revisions`, {
          responseSchema: revisionRoundSummaryListSchema,
          signal,
        });
      },

      createRound(
        taskId: string,
        input: CreateRevisionRoundClientInput = {},
        signal?: AbortSignal,
      ) {
        return transport.request('POST', `/api/v1/tasks/${encodeURIComponent(taskId)}/revisions`, {
          body: input,
          inputSchema: createRevisionRoundSchema,
          responseSchema: createdRevisionRoundResponseSchema,
          signal,
        });
      },

      decide(roundId: string, input: UpdateRevisionDecisionInput, signal?: AbortSignal) {
        return transport.request(
          'PATCH',
          `/api/v1/revisions/${encodeURIComponent(roundId)}/decision`,
          {
            body: input,
            inputSchema: updateRevisionDecisionSchema,
            responseSchema: updateRevisionDecisionResponseSchema,
            signal,
          },
        );
      },

      addItem(
        roundId: string,
        input: CreateRevisionItemClientInput,
        signal?: AbortSignal,
      ): Promise<RevisionItemDto> {
        return transport.request(
          'POST',
          `/api/v1/revisions/${encodeURIComponent(roundId)}/items`,
          {
            body: input,
            inputSchema: createRevisionItemSchema,
            responseSchema: revisionItemDtoSchema,
            signal,
          },
        );
      },

      updateItem(
        roundId: string,
        itemId: string,
        input: UpdateRevisionItemInput,
        signal?: AbortSignal,
      ): Promise<RevisionItemDto> {
        return transport.request(
          'PATCH',
          `/api/v1/revisions/${encodeURIComponent(roundId)}/items/${encodeURIComponent(itemId)}`,
          {
            body: input,
            inputSchema: updateRevisionItemSchema,
            responseSchema: revisionItemDtoSchema,
            signal,
          },
        );
      },

      deleteItem(roundId: string, itemId: string, signal?: AbortSignal) {
        return transport.request(
          'DELETE',
          `/api/v1/revisions/${encodeURIComponent(roundId)}/items/${encodeURIComponent(itemId)}`,
          {
            responseSchema: deletedIdResponseSchema,
            signal,
          },
        );
      },
    },

    attachments: {
      presignUpload(input: z.input<typeof presignUploadSchema>, signal?: AbortSignal) {
        return transport.request('POST', '/api/v1/attachments/presign-upload', {
          body: input,
          inputSchema: presignUploadSchema,
          responseSchema: presignUploadResponseSchema,
          signal,
        });
      },

      confirm(id: string, signal?: AbortSignal): Promise<AttachmentDto> {
        return transport.request(
          'POST',
          `/api/v1/attachments/${encodeURIComponent(id)}/confirm`,
          {
            responseSchema: attachmentDtoSchema,
            signal,
          },
        );
      },

      presignDownload(id: string, signal?: AbortSignal) {
        return transport.request(
          'GET',
          `/api/v1/attachments/${encodeURIComponent(id)}/presign-download`,
          {
            responseSchema: presignDownloadResponseSchema,
            signal,
          },
        );
      },

      delete(id: string, signal?: AbortSignal) {
        return transport.request('DELETE', `/api/v1/attachments/${encodeURIComponent(id)}`, {
          responseSchema: deletedIdResponseSchema,
          signal,
        });
      },
    },

    notifications: {
      list(params?: ListNotificationsParams, signal?: AbortSignal) {
        return transport.request('GET', '/api/v1/notifications', {
          query: params
            ? {
                unreadOnly: params.unreadOnly,
                limit: params.limit,
              }
            : undefined,
          responseSchema: notificationsListResponseSchema,
          signal,
        });
      },

      markRead(input: MarkNotificationsInput, signal?: AbortSignal) {
        return transport.request('PATCH', '/api/v1/notifications', {
          body: input,
          inputSchema: markNotificationsSchema,
          responseSchema: markNotificationsResponseSchema,
          signal,
        });
      },
    },

    deviceTokens: {
      list(signal?: AbortSignal): Promise<DeviceTokenDto[]> {
        return transport.request('GET', '/api/v1/device-tokens', {
          responseSchema: deviceTokenListSchema,
          signal,
        });
      },

      register(input: RegisterDeviceTokenInput, signal?: AbortSignal): Promise<DeviceTokenDto> {
        return transport.request('POST', '/api/v1/device-tokens', {
          body: input,
          inputSchema: registerDeviceTokenSchema,
          responseSchema: deviceTokenDtoSchema,
          signal,
        });
      },

      revoke(id: string, signal?: AbortSignal) {
        return transport.request('DELETE', `/api/v1/device-tokens/${encodeURIComponent(id)}`, {
          responseSchema: revokedIdResponseSchema,
          signal,
        });
      },

      revokeByToken(token: string, signal?: AbortSignal) {
        return transport.request('DELETE', '/api/v1/device-tokens', {
          body: { token },
          inputSchema: z.object({ token: z.string().trim().min(1) }),
          responseSchema: revokedIdResponseSchema,
          signal,
        });
      },
    },

    ai: {
      async *chatStream(
        input: AiChatStreamClientInput,
        signal?: AbortSignal,
      ): AsyncGenerator<AiChatStreamEvent, void, undefined> {
        for await (const frame of transport.streamSSE('POST', '/api/v1/ai/chat', {
          body: { ...input, stream: true },
          inputSchema: aiChatRequestSchema,
          signal,
        })) {
          yield frame as AiChatStreamEvent;
        }
      },
    },
  };
}

export type WorkloopClient = ReturnType<typeof createWorkloopClient>;
