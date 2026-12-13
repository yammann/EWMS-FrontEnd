import { Injectable } from '@angular/core';

/** إطار الطباعة الحالي: إطار واحد في كل وقت، يُزال مع رابطه بالطباعة التالية أو بعد مهلة أو بمغادرة الصفحة */
let active: { frame: HTMLIFrameElement; url: string; timer: ReturnType<typeof setTimeout> } | null =
  null;
/** مهلة إزالة الإطار: نافذة الطباعة قد تبقى مفتوحة، وإلغاء الرابط قبلها يفرغ المعاينة */
const KEEP_MS = 5 * 60_000;
/** لم يُحمَّل الملف في الإطار: يُعدّ فشلاً فتُعرض المعاينة بدلاً منه */
const LOAD_TIMEOUT_MS = 30_000;

export function releasePrintFrame() {
  if (!active) return;
  clearTimeout(active.timer);
  active.frame.remove();
  URL.revokeObjectURL(active.url);
  active = null;
}

/**
 * يطبع ملف PDF أو صورة من المتصفح بلا نقطة طباعة في الخادم: يُحمَّل الملف في إطار مخفي من رابط blob، ثم print() للإطار.
 * الصورة تُوضع في صفحة صغيرة (srcdoc) تُصغّرها لتتسع للورقة. CSP تسمح بـ frame-src وimg-src blob: ولا سكربت مضمّن هنا.
 * يُرفض الوعد إن تعذّرت الطباعة البرمجية (بعض عارضات PDF) فيعرض المستدعي الملف في نافذة المعاينة ليُطبع من شريطها.
 */
export function printBlob(blob: Blob, doc: Document = document): Promise<void> {
  releasePrintFrame();
  const url = URL.createObjectURL(blob);
  const frame = doc.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = 'position:fixed;inset-inline-end:0;bottom:0;width:0;height:0;border:0;';
  if (blob.type.startsWith('image/')) {
    frame.srcdoc =
      '<!doctype html><html><head><style>@page{margin:10mm}html,body{margin:0;height:100%}' +
      'img{display:block;max-width:100%;max-height:100vh;margin:auto;object-fit:contain}</style></head>' +
      `<body><img src="${url}" alt=""></body></html>`;
  } else {
    frame.src = url;
  }
  active = { frame, url, timer: setTimeout(releasePrintFrame, KEEP_MS) };
  return new Promise<void>((resolve, reject) => {
    const fail = (reason: unknown) => {
      releasePrintFrame();
      reject(reason);
    };
    const timeout = setTimeout(() => fail(new Error('تعذّر تحميل الملف للطباعة')), LOAD_TIMEOUT_MS);
    frame.addEventListener(
      'load',
      () => {
        clearTimeout(timeout);
        try {
          const win = frame.contentWindow;
          if (!win) throw new Error('تعذّرت الطباعة من المتصفح');
          win.focus();
          win.print();
          resolve();
        } catch (e) {
          fail(e);
        }
      },
      { once: true },
    );
    doc.body.appendChild(frame);
  });
}

/** طباعة ملف من المتصفح (خدمة كي تُستبدل في الاختبارات؛ jsdom لا يطبع) */
@Injectable({ providedIn: 'root' })
export class FilePrinter {
  print(blob: Blob): Promise<void> {
    return printBlob(blob);
  }
  release() {
    releasePrintFrame();
  }
}
