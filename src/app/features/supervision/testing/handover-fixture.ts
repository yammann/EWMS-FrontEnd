import { SupervisionInvestmentHandover } from '../data-access/supervision.models';
import { acceptanceFixture } from './acceptance-fixture';

/** محضر تسليم مرحلي للاستثمار بعملين */
export const handoverFixture = (over: object = {}, document: object = {}) =>
  ({
    document: {
      ...acceptanceFixture().document,
      id: 46,
      kind: 46,
      kindName: 'محضر تسليم للاستثمار',
      paperCode: 'PC_05',
      number: 'PC05-26-0001',
      members: [],
      ...document,
    },
    isFinal: false,
    works: 'الطابق الأرضي\nالسور الخارجي',
    condition: null,
    delivererName: 'مدير الموقع',
    delivererTitle: 'مهندس',
    receiverName: 'مدير الاستثمار',
    receiverTitle: null,
    ...over,
  }) as unknown as SupervisionInvestmentHandover;
