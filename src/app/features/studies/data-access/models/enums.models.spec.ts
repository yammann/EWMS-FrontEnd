import { PRIORITIES, priorityLabel } from './enums.models';

describe('PRIORITIES', () => {
  it('marks every assignment priority as confidential', () => {
    expect(PRIORITIES.map((p) => p.label)).toEqual(['عاجل جداً وسري', 'عاجل وسري', 'عادي وسري']);
  });

  it('labels from the UI list, falling back to the server name for an unknown value', () => {
    expect(priorityLabel({ priority: 3, priorityName: 'عادي' })).toBe('عادي وسري');
    expect(priorityLabel({ priority: 9, priorityName: 'من الخادم' })).toBe('من الخادم');
  });
});
