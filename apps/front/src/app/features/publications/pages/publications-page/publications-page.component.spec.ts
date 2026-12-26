import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ChannelSuspensionsService } from '../../../../core/channel-suspensions/channel-suspensions.service';
import { NotificationService } from '../../../../core/notifications/notification.service';
import { LocalEvent } from '../../../events/event.model';
import { localEvent } from '../../../events/event.testing';
import { Campaign } from '../../../campaigns/campaign.model';
import { Publication } from '../../publication.model';
import { PublicationCardComponent } from '../../components/publication-card/publication-card.component';
import { PublicationsPageComponent } from './publications-page.component';
import { ScheduleOccurrenceModalComponent } from '../../../occurrences/components/schedule-occurrence-modal/schedule-occurrence-modal.component';
import { provideSignedInAs, signInAs } from '../../../../core/auth/auth.testing';

registerLocaleData(localeFr, 'fr-FR');

const publications: Publication[] = [
  {
    id: 1,
    content: 'Marché de producteurs samedi',
    status: 'VERIFIED',
    campaign: { id: 7, name: 'Parcs & Loisirs' },
    medias: [],
  },
  { id: 2, content: 'Conseil municipal reporté', status: 'DRAFT', medias: [], campaign: null },
  {
    id: 3,
    content: 'Inscriptions au centre de loisirs',
    status: 'DRAFT',
    medias: [],
    campaign: null,
  },
];

/** La carte d'indice `index`, pour lire ce que la page lui transmet. */
function cardAt(
  fixture: ComponentFixture<PublicationsPageComponent>,
  index: number,
): PublicationCardComponent {
  return fixture.debugElement.queryAll(By.directive(PublicationCardComponent))[index]
    .componentInstance;
}

type CardAction =
  | 'publishOnFacebook'
  | 'generateXlsx'
  | 'assignCampaign'
  | 'schedule'
  | 'manageMedias'
  | 'edit'
  | 'remove';

/**
 * Déclenche une action de la carte d'indice `index` comme si elle avait été
 * choisie : le détail des menus de la carte est couvert par son propre spec.
 */
function emitFrom(
  fixture: ComponentFixture<PublicationsPageComponent>,
  index: number,
  action: CardAction,
): void {
  const card = cardAt(fixture, index);
  card[action].emit(card.publication());
  fixture.detectChanges();
}

const campaigns: Campaign[] = [
  {
    id: 7,
    name: 'Parcs & Loisirs',
    description: 'Programme du printemps',
    startDate: null,
    endDate: null,
    status: 'ACTIVE',
    publications: [],
  },
];

describe('PublicationsPageComponent', () => {
  let httpTesting: HttpTestingController;
  let notifications: NotificationService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PublicationsPageComponent],
      providers: [provideSignedInAs(), provideHttpClient(withXhr()), provideHttpClientTesting()],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    // Les messages transitoires passent par le portal de notifications, monté
    // hors de la page : on les vérifie sur le service plutôt que dans le DOM.
    notifications = TestBed.inject(NotificationService);
  });

  /** Crée la page et répond aux requêtes émises à l'initialisation. */
  function render(list: Publication[] = publications, events: LocalEvent[] | null = null): ComponentFixture<PublicationsPageComponent> {
    const fixture = TestBed.createComponent(PublicationsPageComponent);

    httpTesting.expectOne('/api/publications').flush(list);
    // Demandés seulement avec le droit de les voir.
    httpTesting.match('/api/events').forEach((request) => request.flush(events));
    httpTesting.expectOne('/api/campaigns').flush(campaigns);

    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => {
    httpTesting.verify();
  });

  it('should create and load publications and campaigns on init', () => {
    const fixture = render();
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render the header and the create button', () => {
    const compiled = render().nativeElement as HTMLElement;

    expect(compiled.querySelector('h1')?.textContent).toBe('Publications');
    expect(compiled.querySelector('.publications-subtitle')?.textContent).toContain(
      'Gérez et organisez vos publications',
    );
    expect(compiled.querySelector('.publications-create')?.textContent).toContain(
      'Créer une publication',
    );
  });

  it('should render one card per publication', () => {
    const compiled = render().nativeElement as HTMLElement;

    expect(compiled.querySelectorAll('app-publication-card').length).toBe(3);
    expect(compiled.querySelector('.publications-count')?.textContent).toContain('3 publications');
  });

  it('should show `Aucune publication disponible` when the list is empty', () => {
    const compiled = render([]).nativeElement as HTMLElement;

    expect(compiled.querySelector('.publications-placeholder')?.textContent?.trim()).toBe(
      'Aucune publication disponible',
    );
    expect(compiled.querySelector('app-publication-card')).toBeNull();
  });

  it('should compute the counters handed over to the filters bar', () => {
    const compiled = render().nativeElement as HTMLElement;
    const stats = Array.from(compiled.querySelectorAll('.filters-stats li')).map((item) =>
      item.textContent?.replace(/\s+/g, ' ').trim(),
    );

    expect(stats).toEqual(['Total : 3', 'Vérifiées : 1', 'Brouillons : 2', 'Dans campagnes : 1']);
  });

  it('should filter the cards on the search field', () => {
    const fixture = render();
    const compiled = fixture.nativeElement as HTMLElement;

    const search = compiled.querySelector('#publications-search') as HTMLInputElement;
    search.value = 'conseil';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(compiled.querySelectorAll('app-publication-card').length).toBe(1);
    expect(compiled.querySelector('.publications-count')?.textContent).toContain('1 publication');
  });

  it('should filter the cards on the status select', () => {
    const fixture = render();
    const compiled = fixture.nativeElement as HTMLElement;

    const status = compiled.querySelector('#publications-status') as HTMLSelectElement;
    status.value = 'VERIFIED';
    status.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(compiled.querySelectorAll('app-publication-card').length).toBe(1);
  });

  it('should list the loaded campaigns in the campaign filter and filter on them', () => {
    const fixture = render();
    const compiled = fixture.nativeElement as HTMLElement;

    const campaign = compiled.querySelector('#publications-campaign') as HTMLSelectElement;
    const options = Array.from(campaign.options).map((option) => option.textContent?.trim());
    expect(options).toEqual(['Toutes les campagnes', 'Sans campagne', 'Parcs & Loisirs']);

    campaign.value = 'NONE';
    campaign.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(compiled.querySelectorAll('app-publication-card').length).toBe(2);

    campaign.value = '7';
    campaign.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(compiled.querySelectorAll('app-publication-card').length).toBe(1);
  });

  it('should tell the user when the filters exclude everything', () => {
    const fixture = render();
    const compiled = fixture.nativeElement as HTMLElement;

    const search = compiled.querySelector('#publications-search') as HTMLInputElement;
    search.value = 'introuvable';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(compiled.querySelector('.publications-placeholder')?.textContent?.trim()).toBe(
      'Aucune publication ne correspond à ces filtres',
    );
  });

  it('should open the modal, POST the new publication and prepend it to the list', () => {
    const fixture = render();
    const compiled = fixture.nativeElement as HTMLElement;

    compiled.querySelector<HTMLButtonElement>('.publications-create')?.click();
    fixture.detectChanges();
    expect(compiled.querySelector('app-create-publication-modal')).not.toBeNull();

    const textarea = compiled.querySelector('textarea') as HTMLTextAreaElement;
    textarea.value = 'Nouvelle annonce';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    compiled.querySelector('form')?.dispatchEvent(new Event('submit'));

    const request = httpTesting.expectOne('/api/publications');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ content: 'Nouvelle annonce', status: 'VERIFIED' });
    request.flush({ id: 9, content: 'Nouvelle annonce', status: 'VERIFIED', medias: [] });
    fixture.detectChanges();

    expect(compiled.querySelector('app-create-publication-modal')).toBeNull();
    expect(compiled.querySelectorAll('app-publication-card').length).toBe(4);
    expect(notifications.notifications()).toEqual([
      expect.objectContaining({ level: 'success', message: 'Publication créée.' }),
    ]);
  });

  it('should close the modal without any request when it is dismissed', () => {
    const fixture = render();
    const compiled = fixture.nativeElement as HTMLElement;

    compiled.querySelector<HTMLButtonElement>('.publications-create')?.click();
    fixture.detectChanges();

    compiled.querySelector<HTMLButtonElement>('.modal-close')?.click();
    fixture.detectChanges();

    expect(compiled.querySelector('app-create-publication-modal')).toBeNull();
    httpTesting.expectNone('/api/publications');
  });

  it('should publish on Facebook and confirm it', () => {
    const fixture = render();
    const compiled = fixture.nativeElement as HTMLElement;

    emitFrom(fixture, 0, 'publishOnFacebook');

    // La carte concernée se verrouille le temps de la diffusion.
    expect(cardAt(fixture, 0).publishing()).toBe(true);
    expect(compiled.querySelector('.action-publishing')?.textContent).toContain(
      'Publication sur Facebook…',
    );

    const request = httpTesting.expectOne('/api/publications/1/deliveries');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ channel: 'FACEBOOK' });

    request.flush({
      id: 99,
      occurrenceId: 42,
      channel: 'FACEBOOK',
      status: 'PUBLISHED',
      publishedAt: '2026-08-22T10:00:00',
      externalId: '123_456',
    });
    fixture.detectChanges();

    expect(notifications.notifications()).toEqual([
      expect.objectContaining({
        level: 'success',
        message: 'Publication diffusée sur Facebook.',
      }),
    ]);
    expect(cardAt(fixture, 0).publishing()).toBe(false);
  });

  it('should relay the reason returned with the 502 when Facebook refuses the post', () => {
    const fixture = render();

    emitFrom(fixture, 0, 'publishOnFacebook');

    httpTesting
      .expectOne('/api/publications/1/deliveries')
      .flush(
        { message: 'No token available', code: 502 },
        { status: 502, statusText: 'Bad Gateway' },
      );
    fixture.detectChanges();

    httpTesting.expectOne('/api/channels/suspensions').flush([]);

    expect(notifications.notifications()).toEqual([
      expect.objectContaining({
        level: 'error',
        message: 'La publication n’a pas pu être diffusée sur Facebook : No token available',
      }),
    ]);
    // L'échec débloque la carte : l'utilisateur peut réessayer.
    expect(cardAt(fixture, 0).publishing()).toBe(false);
  });

  it('should relay a suspended channel and refresh the suspension banner', () => {
    const fixture = render();
    const suspensions = TestBed.inject(ChannelSuspensionsService);

    emitFrom(fixture, 0, 'publishOnFacebook');

    httpTesting
      .expectOne('/api/publications/1/deliveries')
      .flush(
        {
          message:
            'Diffusions Facebook suspendues depuis le 16/10/2026 à 14:05 : Confirmez votre identité (Facebook, code 368)',
          code: 409,
        },
        { status: 409, statusText: 'Conflict' },
      );
    httpTesting
      .expectOne('/api/channels/suspensions')
      .flush([
        {
          channel: 'FACEBOOK',
          reason: 'Confirmez votre identité (Facebook, code 368)',
          suspendedAt: '2026-10-16T14:05:00',
        },
      ]);

    expect(notifications.notifications()).toEqual([
      expect.objectContaining({
        level: 'error',
        message:
          'La publication n’a pas pu être diffusée sur Facebook : Diffusions Facebook suspendues depuis le ' +
          '16/10/2026 à 14:05 : Confirmez votre identité (Facebook, code 368)',
      }),
    ]);
    expect(suspensions.suspensions()).toEqual([expect.objectContaining({ channel: 'FACEBOOK' })]);
  });

  it('should not fire a second request while a publication is already in flight', () => {
    const fixture = render();

    emitFrom(fixture, 0, 'publishOnFacebook');
    emitFrom(fixture, 0, 'publishOnFacebook');

    httpTesting.expectOne('/api/publications/1/deliveries').flush({
      id: 99,
      occurrenceId: 42,
      channel: 'FACEBOOK',
      status: 'PUBLISHED',
      publishedAt: '2026-08-22T10:00:00',
      externalId: '123_456',
    });
  });

  it('should download the EventProxy export of a publication', () => {
    URL.createObjectURL = vi.fn(() => 'blob:export');
    URL.revokeObjectURL = vi.fn();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const fixture = render();

    emitFrom(fixture, 0, 'generateXlsx');
    httpTesting.expectOne('/api/publications/1/xlsx').flush(new Blob(['xlsx']), {
      headers: {
        'Content-Disposition': 'attachment; filename="EventProxy-2026-11-17-publication-1.xlsx"',
      },
    });

    expect(click).toHaveBeenCalledTimes(1);
    expect((click.mock.instances[0] as unknown as HTMLAnchorElement).download).toBe(
      'EventProxy-2026-11-17-publication-1.xlsx',
    );
    expect(notifications.notifications()).toEqual([]);
    click.mockRestore();
  });

  it('should explain that only a verified publication can be exported', () => {
    const fixture = render();

    emitFrom(fixture, 0, 'generateXlsx');
    httpTesting
      .expectOne('/api/publications/1/xlsx')
      .flush(new Blob(['{}']), { status: 409, statusText: 'Conflict' });

    expect(notifications.notifications()).toEqual([
      expect.objectContaining({
        level: 'error',
        message: 'Seule une publication vérifiée peut être exportée.',
      }),
    ]);
  });

  describe('rattachement à une campagne', () => {
    /** Ouvre la modale sur la publication d'indice `index`. */
    function openModal(index = 1) {
      const fixture = render();
      const compiled = fixture.nativeElement as HTMLElement;

      emitFrom(fixture, index, 'assignCampaign');

      return { fixture, compiled };
    }

    function chooseAndSubmit(
      compiled: HTMLElement,
      fixture: ComponentFixture<PublicationsPageComponent>,
      value: string,
    ) {
      const select = compiled.querySelector('#assign-campaign') as HTMLSelectElement;
      select.value = value;
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();

      compiled.querySelector<HTMLButtonElement>('app-assign-campaign-modal .primary')!.click();
      fixture.detectChanges();
    }

    it('should open the modal on the publication that was clicked', () => {
      const { compiled } = openModal();

      expect(compiled.querySelector('app-assign-campaign-modal')).not.toBeNull();
      expect(compiled.querySelector('.assign-publication')?.textContent).toContain(
        'Conseil municipal reporté',
      );
    });

    it('should PUT the chosen campaign and refresh the card', () => {
      const { fixture, compiled } = openModal();

      chooseAndSubmit(compiled, fixture, '7');

      const request = httpTesting.expectOne('/api/publications/2/campaign');
      expect(request.request.method).toBe('PUT');
      expect(request.request.body).toEqual({ campaignId: 7 });

      request.flush({ ...publications[1], campaign: { id: 7, name: 'Parcs & Loisirs' } });
      fixture.detectChanges();

      expect(compiled.querySelector('app-assign-campaign-modal')).toBeNull();
      expect(notifications.notifications()).toEqual([
        expect.objectContaining({
          level: 'success',
          message: 'Publication rattachée à « Parcs & Loisirs ».',
        }),
      ]);
      expect(compiled.querySelectorAll('app-publication-card')[1].textContent).toContain(
        'Parcs & Loisirs',
      );
    });

    it('should tell the publication was detached', () => {
      const { fixture, compiled } = openModal(0);

      chooseAndSubmit(compiled, fixture, 'NONE');

      httpTesting
        .expectOne('/api/publications/1/campaign')
        .flush({ ...publications[0], campaign: null });
      fixture.detectChanges();

      expect(notifications.notifications()).toEqual([
        expect.objectContaining({
          level: 'success',
          message: 'Publication détachée de sa campagne.',
        }),
      ]);
    });

    it('should keep the modal open and warn when the call fails', () => {
      const { fixture, compiled } = openModal();

      chooseAndSubmit(compiled, fixture, '7');

      httpTesting
        .expectOne('/api/publications/2/campaign')
        .flush('boom', { status: 404, statusText: 'Not Found' });
      fixture.detectChanges();

      expect(compiled.querySelector('app-assign-campaign-modal')).not.toBeNull();
      expect(notifications.notifications()).toEqual([
        expect.objectContaining({
          level: 'error',
          message: 'La campagne n’a pas pu être enregistrée.',
        }),
      ]);
    });
  });

  describe('programmation', () => {
    function openModal(index = 0) {
      const fixture = render();
      const compiled = fixture.nativeElement as HTMLElement;

      emitFrom(fixture, index, 'schedule');

      return { fixture, compiled };
    }

    function fillAndSubmit(
      fixture: ComponentFixture<PublicationsPageComponent>,
      compiled: HTMLElement,
      date: string,
      time = '',
    ) {
      const dateInput = compiled.querySelector<HTMLInputElement>('#schedule-date-0')!;
      dateInput.value = date;
      dateInput.dispatchEvent(new Event('input'));
      const timeInput = compiled.querySelector<HTMLInputElement>('#schedule-time-0')!;
      timeInput.value = time;
      timeInput.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      compiled.querySelector<HTMLButtonElement>('app-schedule-occurrence-modal .primary')!.click();
      fixture.detectChanges();
    }

    const scheduled = {
      id: 30,
      scheduledAt: '2026-10-03T18:30:00',
      pinned: false,
      status: 'SCHEDULED',
      publication: publications[0],
      deliveries: [{ id: 300, channel: 'FACEBOOK', status: 'PENDING' }],
    };

    it('should open the modal on the publication that was clicked', () => {
      const { compiled } = openModal(0);

      expect(compiled.querySelector('.schedule-publication')?.textContent).toContain(
        'Marché de producteurs samedi',
      );
    });

    it('should not let a draft be scheduled', () => {
      const fixture = render();
      const draftCard = (fixture.nativeElement as HTMLElement).querySelectorAll(
        'app-publication-card',
      )[1];

      // Un brouillon ne propose pas « Diffuser », seulement « Relire et valider ».
      expect(draftCard.querySelector('.action-diffuse')).toBeNull();
      expect(draftCard.querySelector('.action-review')).not.toBeNull();
    });

    it('should POST a day-only schedule and announce the time chosen by the back', () => {
      const { fixture, compiled } = openModal();

      fillAndSubmit(fixture, compiled, '2026-10-03');

      const request = httpTesting.expectOne('/api/occurrences/batch');
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({
        publicationId: 1,
        channels: ['FACEBOOK'],
        slots: [{ date: '2026-10-03' }],
      });

      request.flush([scheduled]);
      fixture.detectChanges();

      expect(compiled.querySelector('app-schedule-occurrence-modal')).toBeNull();
      expect(notifications.notifications()).toEqual([
        expect.objectContaining({
          level: 'success',
          message: expect.stringMatching(
            /^Diffusion programmée le samedi 3 octobre à 18:30 — l’heure s’ajustera/,
          ),
        }),
      ]);
    });

    it('should POST a precise time as a pinned schedule', () => {
      const { fixture, compiled } = openModal();

      fillAndSubmit(fixture, compiled, '2026-10-03', '17:45');

      const request = httpTesting.expectOne('/api/occurrences/batch');
      expect(request.request.body).toEqual({
        publicationId: 1,
        channels: ['FACEBOOK'],
        slots: [{ scheduledAt: '2026-10-03T17:45:00' }],
      });

      request.flush([{ ...scheduled, scheduledAt: '2026-10-03T17:45:00', pinned: true }]);

      expect(notifications.notifications()).toEqual([
        expect.objectContaining({
          level: 'success',
          message: 'Diffusion programmée le samedi 3 octobre à 17:45.',
        }),
      ]);
    });

    it('should POST several dates at once and sum them up', () => {
      const { fixture, compiled } = openModal();

      compiled.querySelector<HTMLButtonElement>('.schedule-add')!.click();
      fixture.detectChanges();
      const second = compiled.querySelector<HTMLInputElement>('#schedule-date-1')!;
      second.value = '2026-12-04';
      second.dispatchEvent(new Event('input'));
      fillAndSubmit(fixture, compiled, '2026-11-11');

      const request = httpTesting.expectOne('/api/occurrences/batch');
      expect(request.request.body).toEqual({
        publicationId: 1,
        channels: ['FACEBOOK'],
        slots: [{ date: '2026-11-11' }, { date: '2026-12-04' }],
      });

      request.flush([
        { ...scheduled, id: 31, scheduledAt: '2026-11-11T18:30:00' },
        { ...scheduled, id: 32, scheduledAt: '2026-12-04T18:30:00' },
      ]);
      fixture.detectChanges();

      expect(compiled.querySelector('app-schedule-occurrence-modal')).toBeNull();
      expect(notifications.notifications()).toEqual([
        expect.objectContaining({
          level: 'success',
          message: expect.stringMatching(
            /^2 diffusions programmées : 11\/11\/2026, 04\/12\/2026 — l’heure s’ajustera/,
          ),
        }),
      ]);
    });

    it('should say that nothing was scheduled when one of several dates is refused', () => {
      const { fixture, compiled } = openModal();

      compiled.querySelector<HTMLButtonElement>('.schedule-add')!.click();
      fixture.detectChanges();
      const second = compiled.querySelector<HTMLInputElement>('#schedule-date-1')!;
      second.value = '2026-12-04';
      second.dispatchEvent(new Event('input'));
      fillAndSubmit(fixture, compiled, '2026-09-25');

      httpTesting
        .expectOne('/api/occurrences/batch')
        .flush(
          { message: 'Plus aucune publication possible le 2026-09-25.', code: 400 },
          { status: 400, statusText: 'Bad Request' },
        );
      fixture.detectChanges();

      expect(compiled.querySelector('app-schedule-occurrence-modal')).not.toBeNull();
      expect(notifications.notifications()).toEqual([
        expect.objectContaining({
          level: 'error',
          message:
            'Aucune diffusion n’a été programmée. Plus aucune publication possible le 2026-09-25.',
        }),
      ]);
    });

    it('should keep the modal open and relay the reason of a refusal', () => {
      const { fixture, compiled } = openModal();

      fillAndSubmit(fixture, compiled, '2026-09-25');

      httpTesting
        .expectOne('/api/occurrences/batch')
        .flush(
          {
            message:
              'Plus aucune publication possible le 2026-09-25 : la fenêtre 15:00–22:00 est passée.',
            code: 400,
          },
          { status: 400, statusText: 'Bad Request' },
        );
      fixture.detectChanges();

      expect(compiled.querySelector('app-schedule-occurrence-modal')).not.toBeNull();
      expect(notifications.notifications()).toEqual([
        expect.objectContaining({
          level: 'error',
          message:
            'La diffusion n’a pas pu être programmée. Plus aucune publication possible le 2026-09-25 : la fenêtre 15:00–22:00 est passée.',
        }),
      ]);
    });

    describe('répétition', () => {
      /** Publication 1, de la campagne 7 qui finit le 31/03/2027 ; modale ouverte sur « Répéter ». */
      function openRepeat() {
        const fixture = TestBed.createComponent(PublicationsPageComponent);
        httpTesting.expectOne('/api/publications').flush(publications);
        httpTesting.expectOne('/api/events').flush([]);
        httpTesting
          .expectOne('/api/campaigns')
          .flush([{ ...campaigns[0], endDate: '2027-03-31T00:00:00' }]);
        fixture.detectChanges();
        emitFrom(fixture, 0, 'schedule');
        const compiled = fixture.nativeElement as HTMLElement;
        compiled.querySelector<HTMLButtonElement>('.schedule-mode-repeat')!.click();
        fixture.detectChanges();
        const modal = fixture.debugElement.query(By.directive(ScheduleOccurrenceModalComponent))
          .componentInstance as ScheduleOccurrenceModalComponent;
        return { fixture, compiled, modal };
      }

      it('should end the repetition with the campaign by default, and POST the series', () => {
        const { fixture, compiled, modal } = openRepeat();

        expect(modal.repeat.controls.until.value).toBe('2027-03-31');
        modal.repeat.controls.startDate.setValue('2026-11-23');
        compiled
          .querySelector<HTMLButtonElement>('app-schedule-occurrence-modal .primary')!
          .click();
        fixture.detectChanges();

        const request = httpTesting.expectOne('/api/occurrence-series');
        expect(request.request.method).toBe('POST');
        expect(request.request.body).toEqual({
          publicationId: 1,
          channels: ['FACEBOOK'],
          rule: 'FREQ=WEEKLY;UNTIL=20270331',
          startDate: '2026-11-23',
          time: null,
        });
        request.flush({ id: 3, upcoming: 4 });
        fixture.detectChanges();

        expect(compiled.querySelector('app-schedule-occurrence-modal')).toBeNull();
        expect(notifications.notifications()).toEqual([
          expect.objectContaining({
            level: 'success',
            title: 'Répétition programmée',
            message: expect.stringContaining(
              'Chaque semaine, à partir du 23/11/2026, heure automatique, jusqu’au 31/03/2027. 4 diffusions déjà programmées',
            ),
          }),
        ]);
      });

      it('should keep the modal open with the reason when the back refuses', () => {
        const { fixture, compiled, modal } = openRepeat();

        modal.repeat.controls.startDate.setValue('2026-11-23');
        compiled
          .querySelector<HTMLButtonElement>('app-schedule-occurrence-modal .primary')!
          .click();
        httpTesting
          .expectOne('/api/occurrence-series')
          .flush(
            { message: 'Règle de répétition invalide : FREQ manquant.' },
            { status: 400, statusText: 'Bad Request' },
          );
        fixture.detectChanges();

        expect(compiled.querySelector('app-schedule-occurrence-modal')).not.toBeNull();
        expect(notifications.notifications()).toEqual([
          expect.objectContaining({
            level: 'error',
            message:
              'La répétition n’a pas pu être programmée. Règle de répétition invalide : FREQ manquant.',
          }),
        ]);
      });
    });
  });

  it('should show the loader while the publications are being fetched', () => {
    const fixture = TestBed.createComponent(PublicationsPageComponent);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.publications-loading app-loader')).not.toBeNull();
    expect(compiled.querySelector('app-publication-card')).toBeNull();

    httpTesting.expectOne('/api/publications').flush(publications);
    httpTesting.expectOne('/api/events').flush([]);
    httpTesting.expectOne('/api/campaigns').flush(campaigns);
    fixture.detectChanges();

    expect(compiled.querySelector('.publications-loading')).toBeNull();
    expect(compiled.querySelectorAll('app-publication-card').length).toBe(3);
  });

  it('should show the loader in the submit button while the creation is in flight', () => {
    const fixture = render();
    const compiled = fixture.nativeElement as HTMLElement;

    compiled.querySelector<HTMLButtonElement>('.publications-create')?.click();
    fixture.detectChanges();

    const textarea = compiled.querySelector<HTMLTextAreaElement>('#content') as HTMLTextAreaElement;
    textarea.value = 'Nouvelle annonce';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const submit = compiled.querySelector<HTMLButtonElement>('.publication-form-submit');
    submit?.click();
    fixture.detectChanges();

    expect(submit?.querySelector('app-loader')).not.toBeNull();
    expect(submit?.disabled).toBe(true);
    expect(compiled.querySelector<HTMLButtonElement>('.publication-form-cancel')?.disabled).toBe(
      true,
    );

    httpTesting
      .expectOne('/api/publications')
      .flush({ id: 9, content: 'Nouvelle annonce', status: 'VERIFIED', medias: [] });
    fixture.detectChanges();

    // La modale part avec le loader une fois la publication créée.
    expect(compiled.querySelector('app-create-publication-modal')).toBeNull();
  });

  it('should release the submit button when the creation fails', () => {
    const fixture = render();
    const compiled = fixture.nativeElement as HTMLElement;

    compiled.querySelector<HTMLButtonElement>('.publications-create')?.click();
    fixture.detectChanges();

    const textarea = compiled.querySelector<HTMLTextAreaElement>('#content') as HTMLTextAreaElement;
    textarea.value = 'Nouvelle annonce';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    compiled.querySelector<HTMLButtonElement>('.publication-form-submit')?.click();
    fixture.detectChanges();

    httpTesting.expectOne('/api/publications').flush('boom', {
      status: 500,
      statusText: 'Server Error',
    });
    fixture.detectChanges();

    const submit = compiled.querySelector<HTMLButtonElement>('.publication-form-submit');
    expect(submit?.disabled).toBe(false);
    expect(submit?.querySelector('app-loader')).toBeNull();
  });

  it('should surface a loading error instead of the list', () => {
    const fixture = TestBed.createComponent(PublicationsPageComponent);

    httpTesting.expectOne('/api/publications').flush('boom', {
      status: 500,
      statusText: 'Server Error',
    });
    httpTesting.expectOne('/api/events').flush([]);
    httpTesting.expectOne('/api/campaigns').flush(campaigns);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.publications-error')?.textContent).toContain(
      'Les publications n’ont pas pu être chargées.',
    );
    expect(compiled.querySelector('app-publication-card')).toBeNull();
  });

  // ------------------------------- Visuels -------------------------------

  describe('media picker', () => {
    const libraryMedia = {
      id: 4,
      title: 'Affiche du marché',
      originalFilename: 'affiche.png',
      contentType: 'image/png',
      sizeBytes: 1024,
      width: 1200,
      height: 1800,
      altText: null,
      checksum: 'cafe',
      archived: false,
      createdAt: '2026-08-23T10:00:00',
      updatedAt: '2026-08-23T10:00:00',
    };

    /** Rend la page puis ouvre le sélecteur sur la première publication. */
    function open(): ComponentFixture<PublicationsPageComponent> {
      const fixture = render();

      emitFrom(fixture, 0, 'manageMedias');
      fixture.detectChanges();
      return fixture;
    }

    function pickFirstAndSave(fixture: ComponentFixture<PublicationsPageComponent>): void {
      const compiled = fixture.nativeElement as HTMLElement;

      (compiled.querySelector('.picker-item') as HTMLButtonElement).click();
      fixture.detectChanges();
      (compiled.querySelector('.modal-actions .primary') as HTMLButtonElement).click();
    }

    it('should load the library the first time the picker is opened', () => {
      const fixture = open();

      const request = httpTesting.expectOne('/api/medias?archived=false');
      expect(request.request.method).toBe('GET');
      request.flush([libraryMedia]);
      fixture.detectChanges();

      const compiled = fixture.nativeElement as HTMLElement;
      expect(compiled.querySelector('app-media-picker-modal')).not.toBeNull();
      expect(compiled.querySelectorAll('.picker-item').length).toBe(1);
    });

    it('should not reload the library on a second opening', () => {
      const fixture = open();
      httpTesting.expectOne('/api/medias?archived=false').flush([libraryMedia]);
      fixture.detectChanges();

      const compiled = fixture.nativeElement as HTMLElement;
      (compiled.querySelector('.modal-close') as HTMLButtonElement).click();
      fixture.detectChanges();
      emitFrom(fixture, 0, 'manageMedias');
      fixture.detectChanges();

      // La médiathèque ne change pas pendant qu'on parcourt la page.
      httpTesting.expectNone('/api/medias?archived=false');
    });

    it('should PUT the selection and refresh the card', () => {
      const fixture = open();
      httpTesting.expectOne('/api/medias?archived=false').flush([libraryMedia]);
      fixture.detectChanges();

      pickFirstAndSave(fixture);

      const request = httpTesting.expectOne('/api/publications/1/medias');
      expect(request.request.method).toBe('PUT');
      expect(request.request.body).toEqual({ mediaIds: [4] });

      request.flush({ ...publications[0], medias: [libraryMedia] });
      fixture.detectChanges();

      const compiled = fixture.nativeElement as HTMLElement;
      expect(compiled.querySelector('app-media-picker-modal')).toBeNull();
      expect(compiled.querySelector('.media-thumbnail')?.getAttribute('src')).toBe(
        '/api/medias/4/file',
      );
      expect(notifications.notifications()).toEqual([
        expect.objectContaining({ level: 'success', message: 'Visuels enregistrés.' }),
      ]);
    });

    it('should report a failed attachment without closing the picker', () => {
      const fixture = open();
      httpTesting.expectOne('/api/medias?archived=false').flush([libraryMedia]);
      fixture.detectChanges();

      pickFirstAndSave(fixture);

      httpTesting
        .expectOne('/api/publications/1/medias')
        .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-media-picker-modal'),
      ).not.toBeNull();
      expect(notifications.notifications()).toEqual([expect.objectContaining({ level: 'error' })]);
    });

    it('should tell the user when the library cannot be loaded', () => {
      const fixture = open();
      httpTesting
        .expectOne('/api/medias?archived=false')
        .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(notifications.notifications()).toEqual([
        expect.objectContaining({
          level: 'error',
          message: expect.stringContaining('médiathèque'),
        }),
      ]);
    });
  });

  describe('modification', () => {
    function openModal(index = 1) {
      const fixture = render();
      const compiled = fixture.nativeElement as HTMLElement;

      emitFrom(fixture, index, 'edit');
      fixture.detectChanges();

      return { fixture, compiled };
    }

    function typeAndSubmit(
      fixture: ComponentFixture<PublicationsPageComponent>,
      compiled: HTMLElement,
      content: string,
    ) {
      const textarea = compiled.querySelector(
        'app-create-publication-modal textarea',
      ) as HTMLTextAreaElement;
      textarea.value = content;
      textarea.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      compiled
        .querySelector('app-create-publication-modal form')
        ?.dispatchEvent(new Event('submit'));
      fixture.detectChanges();
    }

    it('should open the modal prefilled with the publication that was clicked', () => {
      const { compiled } = openModal();

      expect(compiled.querySelector('#create-publication-title')?.textContent).toContain(
        'Modifier la publication',
      );
      expect(
        (compiled.querySelector('app-create-publication-modal textarea') as HTMLTextAreaElement)
          .value,
      ).toBe('Conseil municipal reporté');
      expect(
        (compiled.querySelector('app-create-publication-modal #status') as HTMLInputElement)
          .checked,
      ).toBe(false);
    });

    it('should PUT the new content and refresh the card', () => {
      const { fixture, compiled } = openModal();

      typeAndSubmit(fixture, compiled, 'Conseil municipal reporté au 12 novembre');

      const request = httpTesting.expectOne('/api/publications/2');
      expect(request.request.method).toBe('PUT');
      expect(request.request.body).toEqual({
        content: 'Conseil municipal reporté au 12 novembre',
        status: 'DRAFT',
      });

      request.flush({ ...publications[1], content: 'Conseil municipal reporté au 12 novembre' });
      fixture.detectChanges();

      expect(compiled.querySelector('app-create-publication-modal')).toBeNull();
      expect(compiled.querySelectorAll('app-publication-card')[1].textContent).toContain(
        'au 12 novembre',
      );
      expect(notifications.notifications()).toEqual([
        expect.objectContaining({ level: 'success', message: 'Publication enregistrée.' }),
      ]);
    });

    it('should keep the modal open and warn when the call fails', () => {
      const { fixture, compiled } = openModal();

      typeAndSubmit(fixture, compiled, 'Conseil municipal reporté au 12 novembre');
      httpTesting
        .expectOne('/api/publications/2')
        .flush('boom', { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(compiled.querySelector('app-create-publication-modal')).not.toBeNull();
      expect(notifications.notifications()).toEqual([
        expect.objectContaining({
          level: 'error',
          message: 'La publication n’a pas pu être enregistrée.',
        }),
      ]);
    });
  });

  describe('suppression', () => {
    function confirmDelete(index = 1) {
      const fixture = render();
      const compiled = fixture.nativeElement as HTMLElement;
      emitFrom(fixture, index, 'remove');

      return { fixture, compiled };
    }

    it('should DELETE the publication and remove its card', () => {
      const { fixture, compiled } = confirmDelete();

      const request = httpTesting.expectOne('/api/publications/2');
      expect(request.request.method).toBe('DELETE');
      request.flush(null, { status: 204, statusText: 'No Content' });
      fixture.detectChanges();

      expect(compiled.querySelectorAll('app-publication-card').length).toBe(2);
      expect(compiled.textContent).not.toContain('Conseil municipal reporté');
      expect(notifications.notifications()).toEqual([
        expect.objectContaining({ level: 'success', message: 'Publication supprimée.' }),
      ]);
    });

    it('should lock the delete button while the request is in flight', () => {
      const { fixture, compiled } = confirmDelete();

      expect(cardAt(fixture, 1).deleting()).toBe(true);
      expect(
        compiled.querySelectorAll('app-publication-card')[1].querySelector('.solid-button-pending')
          ?.textContent,
      ).toContain('Suppression…');

      httpTesting
        .expectOne('/api/publications/2')
        .flush(null, { status: 204, statusText: 'No Content' });
      fixture.detectChanges();
    });

    it('should keep the card and relay the reason of a 409', () => {
      const { fixture, compiled } = confirmDelete();

      httpTesting
        .expectOne('/api/publications/2')
        .flush(
          { message: 'La publication 2 a une diffusion en cours ou imminente.' },
          { status: 409, statusText: 'Conflict' },
        );
      fixture.detectChanges();

      expect(compiled.querySelectorAll('app-publication-card').length).toBe(3);
      expect(notifications.notifications()).toEqual([
        expect.objectContaining({
          level: 'error',
          message:
            'La publication n’a pas pu être supprimée. La publication 2 a une diffusion en cours ou imminente.',
        }),
      ]);
    });
  });

  describe('selon les droits', () => {
    it('should only show the publications to a reader: no creation, no action, no campaigns request', () => {
      signInAs(['publications:read']);
      const fixture = TestBed.createComponent(PublicationsPageComponent);
      httpTesting.expectOne('/api/publications').flush(publications);
      httpTesting.expectNone('/api/campaigns');
      fixture.detectChanges();
      const compiled = fixture.nativeElement as HTMLElement;

      expect(compiled.querySelector('.publications-create')).toBeNull();
      expect(compiled.querySelectorAll('app-publication-card')).toHaveLength(3);
      for (const right of [
        'canEdit',
        'canDelete',
        'canPublish',
        'canSchedule',
        'canManageMedias',
        'canAssignCampaign',
      ] as const) {
        expect(cardAt(fixture, 0)[right](), right).toBe(false);
      }
      for (const selector of [
        '.action-diffuse',
        '.action-review',
        '.action-edit',
        'button.campaign',
        '.media-add',
      ]) {
        expect(compiled.querySelector(selector), selector).toBeNull();
      }
    });

    it('should warn an editor without the right to verify, and tell when the publication went back to draft', () => {
      signInAs(['publications:read', 'publications:write', 'campaigns:read']);
      const fixture = render();
      const compiled = fixture.nativeElement as HTMLElement;

      emitFrom(fixture, 0, 'edit');
      fixture.detectChanges();
      expect(
        compiled.querySelector('app-create-publication-modal [role="note"]')?.textContent,
      ).toContain('repassera en brouillon');
      expect(compiled.querySelector('app-create-publication-modal #status')).toBeNull();

      const textarea = compiled.querySelector(
        'app-create-publication-modal textarea',
      ) as HTMLTextAreaElement;
      textarea.value = 'Marché de producteurs dimanche';
      textarea.dispatchEvent(new Event('input'));
      compiled
        .querySelector('app-create-publication-modal form')
        ?.dispatchEvent(new Event('submit'));

      const request = httpTesting.expectOne('/api/publications/1');
      expect(request.request.body).toEqual({
        content: 'Marché de producteurs dimanche',
        status: 'VERIFIED',
      });
      request.flush({
        ...publications[0],
        content: 'Marché de producteurs dimanche',
        status: 'DRAFT',
      });

      expect(notifications.notifications()).toEqual([
        expect.objectContaining({
          level: 'success',
          message: expect.stringContaining('repassée en brouillon'),
        }),
      ]);
    });
  });

  describe('événements annoncés', () => {
    it('should create a publication along with its events, then replace them', () => {
      const fixture = render(publications, [localEvent(), localEvent({ id: 2, title: 'Marché' })]);
      const compiled = fixture.nativeElement as HTMLElement;
      const boxes = () => compiled.querySelectorAll<HTMLInputElement>('app-event-picker input[type="checkbox"]');

      compiled.querySelector<HTMLButtonElement>('.publications-create')!.click();
      fixture.detectChanges();
      const textarea = compiled.querySelector('textarea')!;
      textarea.value = 'Ce week-end';
      textarea.dispatchEvent(new Event('input'));
      boxes()[0].click();
      compiled.querySelector('form')!.dispatchEvent(new Event('submit'));

      const created = httpTesting.expectOne('/api/publications');
      expect(created.request.body).toEqual({ content: 'Ce week-end', status: 'VERIFIED', eventIds: [1] });
      created.flush({ id: 9, content: 'Ce week-end', status: 'VERIFIED', medias: [], campaign: null, events: [localEvent()] });
      fixture.detectChanges();
      expect(compiled.querySelector('.event-tag')?.textContent).toContain('Concert');

      emitFrom(fixture, 0, 'edit');
      expect(Array.from(boxes()).map((box) => box.checked)).toEqual([true, false]);
      boxes()[0].click();
      compiled.querySelector('form')!.dispatchEvent(new Event('submit'));

      const updated = httpTesting.expectOne('/api/publications/9');
      expect(updated.request.body.eventIds).toEqual([]);
      updated.flush({ id: 9, content: 'Ce week-end', status: 'VERIFIED', medias: [], campaign: null, events: [] });
    });

    it('should not ask for the events without the right to see them', () => {
      signInAs(['publications:read', 'publications:write']);
      const fixture = TestBed.createComponent(PublicationsPageComponent);

      httpTesting.expectNone('/api/events');
      httpTesting.expectOne('/api/publications').flush(publications);
      fixture.detectChanges();
    });
  });
});
