/** رسالة ترحيبية (إعدادات النظام) — مطابقة لـ WelcomeMessageResponseDto في الباكاند */
export interface WelcomeMessage {
  id: number;
  title: string;
  message: string;
  isActive: boolean;
  /** UTC بلا منطقة زمنية — اعرضها بـ utcDate */
  createdAt: string;
  updatedAt: string | null;
}

export interface WelcomeMessageBody {
  title: string;
  message: string;
  isActive: boolean;
}

/** يُكتب في العنوان أو النص فيُستبدل باسم المستخدم عند الدخول (WelcomeMessageSupport.NameToken في الباكاند) */
export const WELCOME_NAME_TOKEN = '{الاسم}';
export const WELCOME_DEFAULT_TITLE = 'أهلاً بك';
export const WELCOME_TITLE_MAX = 100;
export const WELCOME_MESSAGE_MAX = 500;

/** الرسالة كما يراها المستخدم عند الدخول (نسخة من WelcomeMessageSupport.ForLogin) — للمعاينة */
export function welcomeAsSeen(m: Pick<WelcomeMessage, 'title' | 'message'>, fullName: string) {
  const fill = (text: string) => text.replaceAll(WELCOME_NAME_TOKEN, fullName.trim());
  return { title: fill(m.title.trim() || WELCOME_DEFAULT_TITLE), message: fill(m.message) };
}
