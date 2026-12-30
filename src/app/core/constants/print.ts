/** ترويسة المطبوعات (نموذج الإجازة، التقارير): اسم الدولة، ويليه اسم الفرع من بيانات المطبوع */
export const PRINT_HEADER = {
  countryAr: 'الجمهورية العربية السورية',
  countryEn: 'Syrian Arab Republic',
};

/** ترويسة كتب قسم التعاقد بلغتيها، كما في نماذجه */
export const PRINT_LETTERHEAD = {
  ar: [PRINT_HEADER.countryAr, 'وزارة الدفاع', 'إدارة الإنشاءات العسكرية'],
  en: [PRINT_HEADER.countryEn, 'Ministry of Defense', 'Department of Military Construction'],
};
