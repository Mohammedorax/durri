// أخطاء API برسائل عربية مفهومة
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const badRequest = (message = 'طلب غير صالح', code = 'BAD_REQUEST', details?: unknown) =>
  new ApiError(400, code, message, details);
export const unauthorized = (message = 'يجب تسجيل الدخول للمتابعة') =>
  new ApiError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = 'لا تملك صلاحية تنفيذ هذا الإجراء') =>
  new ApiError(403, 'FORBIDDEN', message);
export const notFound = (message = 'السجل المطلوب غير موجود') =>
  new ApiError(404, 'NOT_FOUND', message);
export const conflict = (message = 'السجل موجود مسبقاً') => new ApiError(409, 'CONFLICT', message);
export const tooMany = (message = 'تم تجاوز عدد المحاولات المسموح، حاول بعد قليل') =>
  new ApiError(429, 'TOO_MANY_ATTEMPTS', message);
export const unprocessable = (message = 'البيانات المرسلة غير صحيحة', details?: unknown) =>
  new ApiError(422, 'UNPROCESSABLE', message, details);
