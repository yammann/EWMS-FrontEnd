import { Pipe, PipeTransform } from '@angular/core';
import { ExternalManager, externalManagerText } from '../utils/external-manager';

/** {{ project | externalManager }} → «الاسم — الجهة» أو فارغ */
@Pipe({ name: 'externalManager' })
export class ExternalManagerPipe implements PipeTransform {
  transform(value: ExternalManager | null | undefined): string {
    return externalManagerText(value);
  }
}
