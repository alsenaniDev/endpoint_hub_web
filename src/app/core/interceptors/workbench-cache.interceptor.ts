import { HttpErrorResponse, HttpEvent, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable, concat, ignoreElements, of, tap, catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { WorkbenchCacheService } from '../services/workbench-cache.service';
import { apiRequestPath } from './auth.interceptor';

const CACHEABLE_RESOURCES = new Set([
  'dashboard/stats',
  'teams',
  'systems',
  'environments',
  'endpoints'
]);

export const workbenchCacheInterceptor: HttpInterceptorFn = (req, next) => {
  const cache = inject(WorkbenchCacheService);
  const path = apiRequestPath(req.url);

  if (req.method !== 'GET') {
    cache.clear();
    return next(req).pipe(
      tap(event => { if (event instanceof HttpResponse) cache.clear(); }),
      catchError(error => {
        if (error instanceof HttpErrorResponse && (error.status === 401 || error.status === 403)) cache.clear();
        return throwError(() => error);
      })
    );
  }

  if (path === null || !CACHEABLE_RESOURCES.has(path)) return next(req);

  const key = cache.createKey(req.urlWithParams);
  if (!key) return next(req);

  const hit = cache.get(key);
  if (hit?.fresh) return of(hit.response.clone());

  const network = next(req).pipe(
    tap((event: HttpEvent<unknown>) => {
      if (event instanceof HttpResponse) cache.set(key, event);
    }),
    catchError(error => {
      if (error instanceof HttpErrorResponse && (error.status === 401 || error.status === 403)) cache.clear();
      return throwError(() => error);
    })
  );

  // Serve stale data immediately while refreshing the in-memory entry in the background.
  return hit
    ? concat(of(hit.response.clone()), network.pipe(ignoreElements()))
    : network;
};
