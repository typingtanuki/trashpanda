import { TestSuites } from "./configurator";
import { HttpMethods } from "../schema/http-methods";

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

export function isDocumentedStatus(
	possibleStatuses: string[],
	responseStatus: number,
): boolean {
	return possibleStatuses.some(
		(status) =>
			status === "default" ||
			status === String(responseStatus) ||
			(/^[1-5][xX]{2}$/.test(status) &&
				status[0] === String(responseStatus)[0]),
	);
}

export function checkMissingStatus(
	possibleStatuses: string[],
	responseStatus: number,
	extra: TestSuites[],
): boolean {
	if (!extra.includes(TestSuites.statuses)) {
		return false;
	}
	return !isDocumentedStatus(possibleStatuses, responseStatus);
}
