import { Route } from '@angular/router';
import { SUPERVISION_SIGN } from '@core/constants/access';
import { DocumentKind } from './data-access/supervision.models';
import { SUPERVISION_ROUTES } from './supervision.routes';
import { documentLink } from './utils/document-kinds';

/** ما يُوقَّع إلكترونياً: من 23 فما فوق */
const SIGNED = Object.values(DocumentKind).filter((kind) => kind >= DocumentKind.Penalty);

describe('Supervision routes', () => {
  const pages = SUPERVISION_ROUTES[0].children as Route[];

  it('lets a signer open the page of every signed kind without its view permission', () => {
    for (const kind of SIGNED) {
      const [path] = documentLink({ id: 1, kind });
      const page = pages.find((r) => `/supervision/${r.path}` === `${path}/:id`);
      expect(page?.data?.['anyPermission'], `kind ${kind}`).toEqual(
        expect.arrayContaining([...SUPERVISION_SIGN]),
      );
    }
  });
});
