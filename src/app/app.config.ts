import { APP_INITIALIZER, ApplicationConfig } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideAnimations } from '@angular/platform-browser/animations';

import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { workbenchCacheInterceptor } from './core/interceptors/workbench-cache.interceptor';
import { TranslateService } from './core/services/translate.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    provideHttpClient(withInterceptors([authInterceptor, workbenchCacheInterceptor])),
    provideAnimations(),
    {
      provide: APP_INITIALIZER,
      useFactory: (ts: TranslateService) => () => ts.init(),
      deps: [TranslateService],
      multi: true
    }
  ]
};
