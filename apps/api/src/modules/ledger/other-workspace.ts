import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from "@nestjs/common";
import { map } from "rxjs";

/**
 * Drafts captured before the name was left out still carry the id and name of
 * the other workspace they may belong to, which not every member of this one
 * may see. Removed on the way out; the stored rows are left as they are.
 */
export function hideOtherWorkspace<T>(value: T): T {
  if (Array.isArray(value)) return value.map(hideOtherWorkspace) as T;
  if (!value || typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => {
      if (key !== "suggestedWorkspace" || !item || typeof item !== "object") return [key, hideOtherWorkspace(item)];
      const { workspaceId: _id, workspaceName: _name, ...rest } = item as Record<string, unknown>;
      return [key, rest];
    }),
  ) as T;
}

@Injectable()
export class HideOtherWorkspace implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler) {
    return next.handle().pipe(map(hideOtherWorkspace));
  }
}
