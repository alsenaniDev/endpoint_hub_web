import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Lang, LangService } from '../../core/services/lang.service';
import { PublicLandingComponent } from './public-landing.component';

describe('PublicLandingComponent plans', () => {
  let lang: ReturnType<typeof signal<Lang>>;

  beforeEach(async () => {
    lang = signal<Lang>('en');
    await TestBed.configureTestingModule({
      imports: [PublicLandingComponent],
      providers: [
        provideRouter([]),
        { provide: LangService, useValue: { lang, toggle: () => lang.update(value => value === 'ar' ? 'en' : 'ar') } }
      ]
    }).compileComponents();
  });

  it('links to the five plans and offers registration only for Free', () => {
    const fixture = TestBed.createComponent(PublicLandingComponent);
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    const section = page.querySelector<HTMLElement>('#pricing')!;
    const cards = Array.from(section.querySelectorAll('article'));
    expect(page.querySelector('.hero-plan-link')?.getAttribute('href')).toBe('#pricing');
    expect(cards.map(card => card.querySelector('h3')?.textContent?.trim()))
      .toEqual(['Free', 'Starter', 'Professional', 'Business', 'Enterprise']);
    const freeHref = cards[0].querySelector('a')!.getAttribute('href')!;
    expect(new URL(freeHref, 'https://example.test').searchParams.get('mode')).toBe('register');
    expect(cards.slice(1).every(card => card.querySelector('.plan-badge')?.textContent?.trim() === 'Planned')).toBeTrue();
    expect(cards.slice(1).every(card => !card.querySelector('a, button'))).toBeTrue();
    expect(section.textContent).toContain('aren’t available to buy or renew automatically');
  });

  it('renders a real PrimeIcons glyph on the environment testing card in both languages', async () => {
    const fixture = TestBed.createComponent(PublicLandingComponent);
    const page: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    await document.fonts.ready;
    for (const locale of ['en', 'ar'] as const) {
      lang.set(locale);
      fixture.detectChanges();
      const icon = page.querySelector<HTMLElement>('#features .feature-card .pi-play');
      expect(icon).not.toBeNull();
      const glyph = getComputedStyle(icon!, '::before');
      expect(glyph.content).not.toBe('none');
      expect(glyph.content).not.toBe('normal');
      expect(glyph.content).not.toBe('""');
      expect(glyph.fontFamily.toLowerCase()).toContain('primeicons');
    }
  });

  it('switches the plan descriptions and availability to Arabic and RTL', () => {
    const fixture = TestBed.createComponent(PublicLandingComponent);
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    page.querySelector<HTMLButtonElement>('.language')!.click();
    fixture.detectChanges();
    expect(page.querySelector('main')?.getAttribute('dir')).toBe('rtl');
    expect(page.querySelector('#plans-title')?.textContent).toContain('أي خطة تناسب فريقك؟');
    expect(page.querySelector('#pricing .plan-badge-live')?.textContent).toContain('متاحة الآن');
    expect(page.querySelector('#pricing')?.textContent).toContain('ما فيه شراء أو تجديد تلقائي');
  });
});
