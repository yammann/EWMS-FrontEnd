import { WELCOME_DEFAULT_TITLE, WELCOME_NAME_TOKEN, welcomeAsSeen } from './welcome-message.models';

describe('welcomeAsSeen (معاينة الرسالة الترحيبية)', () => {
  it('replaces the name token in both title and message', () => {
    const seen = welcomeAsSeen(
      {
        title: `صباح الخير ${WELCOME_NAME_TOKEN}`,
        message: `أهلاً ${WELCOME_NAME_TOKEN}، يوماً موفقاً`,
      },
      'سارة أحمد',
    );
    expect(seen).toEqual({ title: 'صباح الخير سارة أحمد', message: 'أهلاً سارة أحمد، يوماً موفقاً' });
  });

  it('replaces every occurrence and trims the user name', () => {
    const seen = welcomeAsSeen(
      { title: 't', message: `${WELCOME_NAME_TOKEN} و${WELCOME_NAME_TOKEN}` },
      '  خالد  ',
    );
    expect(seen.message).toBe('خالد وخالد');
  });

  it('falls back to the default title when the title is empty or blank', () => {
    expect(welcomeAsSeen({ title: '', message: 'نص' }, 'س').title).toBe(WELCOME_DEFAULT_TITLE);
    expect(welcomeAsSeen({ title: '   ', message: 'نص' }, 'س').title).toBe(WELCOME_DEFAULT_TITLE);
  });

  it('leaves text without the token untouched', () => {
    expect(welcomeAsSeen({ title: 'عنوان', message: 'نص بلا اسم' }, 'س')).toEqual({
      title: 'عنوان',
      message: 'نص بلا اسم',
    });
  });
});
