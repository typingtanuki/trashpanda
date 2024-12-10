import { match } from 'ts-pattern';
import { TestCategories } from './configurator';
import { HttpMethods } from '../schema/http-methods';

export function isSuccess(status: number, method: HttpMethods): boolean {
  const baseCheck = status >= 200 && status < 300;
  if (method === HttpMethods.GET) {
    return baseCheck && status !== 201;
  }
  return baseCheck;
}

export function isValidation(status: number): boolean {
  return status >= 400 && status < 500;
}

export function isServerFailure(status: number): boolean {
  return status >= 500;
}

export function handleCode(code: string, method: string): number {
  if (/^\d+$/.test(code)) {
    return Number(code);
  }

  return match(method.toLowerCase())
    .with('get', 'patch', 'delete', () => 200)
    .with('post', () => 201)
    .otherwise(() => -1);
}

export function checkMissingStatus(
  possibleStatuses: number[],
  responseStatus: number,
  extra: TestCategories[],
): boolean {
  if (!extra.includes(TestCategories.statuses)) {
    return false;
  }
  return !possibleStatuses.includes(responseStatus);
}
