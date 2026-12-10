import { TestBed } from '@angular/core/testing';
import { DisplayPreferencesComponent } from './display-preferences.component';

describe('Entry display preferences', () => {
  const langKey = 'endpoints-hub-lang';
  const themeKey = 'endpoints-hub-theme';

  it('persists both toggles and applies them to the next mounted view', () => {
    const initialLang = localStorage.getItem(langKey);
    const initialTheme = localStorage.getItem(themeKey);
    const initialDir = document.documentElement.getAttribute('dir');
    const initialHtmlLang = document.documentElement.getAttribute('lang');
    const initialDark = document.body.classList.contains('dark-mode');
    localStorage.setItem(langKey, 'en');
    localStorage.setItem(themeKey, 'light');
    try {
      TestBed.configureTestingModule({ imports: [DisplayPreferencesComponent] });
      const first = TestBed.createComponent(DisplayPreferencesComponent);
      first.detectChanges();
      const element = first.nativeElement as HTMLElement;
      element.querySelector<HTMLButtonElement>('button.language')!.click();
      element.querySelector<HTMLButtonElement>('button.theme')!.click();
      first.detectChanges();
      expect(localStorage.getItem(langKey)).toBe('ar');
      expect(localStorage.getItem(themeKey)).toBe('dark');
      expect(document.documentElement.dir).toBe('rtl');
      expect(document.body.classList.contains('dark-mode')).toBeTrue();
      first.destroy();

      const second = TestBed.createComponent(DisplayPreferencesComponent);
      second.detectChanges();
      expect(second.nativeElement.querySelector('button.language').textContent.trim()).toBe('EN');
      expect(second.nativeElement.querySelector('button.theme').getAttribute('aria-label')).toBe('تفعيل المظهر الفاتح');
    } finally {
      for (const [key, value] of [[langKey, initialLang], [themeKey, initialTheme]] as const) {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      }
      if (initialDir === null) document.documentElement.removeAttribute('dir');
      else document.documentElement.dir = initialDir;
      if (initialHtmlLang === null) document.documentElement.removeAttribute('lang');
      else document.documentElement.lang = initialHtmlLang;
      document.body.classList.toggle('dark-mode', initialDark);
    }
  });
});
