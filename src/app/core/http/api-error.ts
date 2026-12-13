import { HttpErrorResponse } from '@angular/common/http';

/** الشكل الموحّد لأخطاء الـ API في كل التطبيق: رسالة عربية جاهزة للعرض + رمز الحالة */
export interface ApiError {
  status: number;
  message: string;
}

/** يحوّل رد خطأ HTTP إلى ApiError (رسائل الباكاند العربية تُعرض كما هي) */
export function toApiError(error: HttpErrorResponse): ApiError {
  let message = 'حدث خطأ غير متوقع';

  if (error.status === 0) {
    message = 'لا يمكن الاتصال بالخادم';
  } else if (error.status === 400 && error.error?.errors) {
    const errors = error.error.errors;
    const details = Array.isArray(errors)
      ? errors.map((item: { message?: string }) => item.message).filter(Boolean)
      : Object.values(errors).flat();
    message = details.join('، ') || error.error.message || 'بيانات غير صحيحة';
  } else if (error.error?.message) {
    message = error.error.message;
  } else if (error.error?.title) {
    message = error.error.title;
  } else if (error.status === 401) {
    message = 'بيانات الدخول غير صحيحة';
  } else if (error.status === 403) {
    message = 'ليس لديك صلاحية للوصول';
  }

  return { status: error.status, message: arabicOrFallback(message, error.status) };
}

/** الواجهة عربية دائماً: نص خادم بلا حرف عربي (استثناء تقني أو رسالة إطار عمل) يُستبدل بنص عام حسب الحالة */
function arabicOrFallback(message: string, status: number): string {
  if (/[ء-ي]/.test(message)) return message;
  if (status === 400) return 'بيانات غير صحيحة — تحقق من الحقول المُدخلة';
  if (status === 403) return 'ليس لديك صلاحية لهذا الإجراء';
  if (status === 404) return 'العنصر المطلوب غير موجود';
  if (status >= 500) return 'حدث خطأ في الخادم، يرجى المحاولة لاحقاً';
  return 'حدث خطأ غير متوقع';
}
