import { indicatorChange, indicatorValue } from './indicator-format';

describe('indicator format', () => {
  it('writes each unit its own way, and a dash for no data', () => {
    const value = (unit: 'count' | 'amount' | 'percent' | 'days', v: number | null) =>
      indicatorValue({ unit, currency: unit === 'amount' ? 1 : null }, v);
    expect(value('count', 1250)).toBe('1,250');
    expect(value('amount', 41000.5)).toBe('41,000.5 $');
    expect(value('percent', 12.5)).toBe('12.5%');
    expect(value('days', 12)).toBe('12 يوماً');
    expect(value('days', 3.5)).toBe('3.5 يوم');
    expect(value('days', 0)).toBe('0 يوم');
    expect(value('days', null)).toBe('—');
  });

  it('colours a change by what the server calls better', () => {
    const change = (changePercent: number | null, higherIsBetter: boolean | null) =>
      indicatorChange({ changePercent, higherIsBetter });
    expect(change(60, true)).toEqual({ text: 'زاد 60%', tone: 'good' });
    expect(change(60, false)).toEqual({ text: 'زاد 60%', tone: 'bad' });
    expect(change(-12.5, false)).toEqual({ text: 'نقص 12.5%', tone: 'good' });
    expect(change(60, null)).toEqual({ text: 'زاد 60%', tone: '' });
    expect(change(0, true)).toEqual({ text: 'بلا تغيّر', tone: '' });
    expect(change(null, true)).toBeNull();
  });
});
