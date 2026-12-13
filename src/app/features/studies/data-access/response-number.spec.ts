import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Subject } from 'rxjs';
import { StudyDocumentsService, responseNumberSignal } from './study-documents.service';
import { StudyChain } from './studies.models';

describe('responseNumberSignal', () => {
  it('follows the chain and ignores a late answer for a previous chain', () => {
    const answers = new Map<number, Subject<string | null>>();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: StudyDocumentsService,
          useValue: {
            responseNumberOf: (c: StudyChain | null | undefined) => {
              const answer = new Subject<string | null>();
              answers.set(c?.responseId ?? 0, answer);
              return answer;
            },
          },
        },
      ],
    });
    const chain = signal<StudyChain | null>({ responseId: 1 } as StudyChain);
    const number = TestBed.runInInjectionContext(() => responseNumberSignal(() => chain()));
    TestBed.tick();
    expect(number()).toBeNull();

    chain.set({ responseId: 2 } as StudyChain);
    TestBed.tick();
    answers.get(1)!.next('RSP-1'); // ردّ متأخر للسلسلة السابقة: أُلغي فلا يصل
    expect(number()).toBeNull();

    answers.get(2)!.next('RSP-2');
    expect(number()).toBe('RSP-2');
  });
});
