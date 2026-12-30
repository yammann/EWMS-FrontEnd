import { Paper } from '../utils/paper';

/** نص الورقة كما يُقرأ: عنوانها ومخاطَبها وفقراتها ونقاطها، بلا المحارف غير المرئية */
export const paperText = (paper: Paper): string =>
  [
    paper.title,
    ...(paper.letter?.to ?? []),
    ...paper.blocks.flatMap((b) => [
      b.title ?? '',
      b.text ?? '',
      ...(b.steps ?? []),
      ...(b.bullets ?? []),
    ]),
  ]
    .join('\n')
    .replace(/[\u2060\u2068\u2069]/g, '');
