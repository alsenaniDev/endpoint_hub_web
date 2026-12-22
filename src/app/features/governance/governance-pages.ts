import { Observable, expand, reduce, EMPTY, throwError } from 'rxjs';
import { ApiResponse, PagedResult } from '../../core/models/models';

// Fetch the authorized catalogue page-by-page, not by hidden raw IDs.
export function governancePages<T>(load:(page:number)=>Observable<ApiResponse<PagedResult<T>>>):Observable<ApiResponse<PagedResult<T>>> {
  return load(1).pipe(
    expand(r=>!r.success||!r.data?throwError(()=>new Error('Could not load resource catalogue')):
      r.data.hasNextPage&&r.data.items.length>0?load(r.data.pageNumber+1):EMPTY),
    reduce((acc,r)=>({...r,data:r.data?{...r.data,items:[...(acc.data?.items??[]),...r.data.items]}:undefined}),{success:true} as ApiResponse<PagedResult<T>>)
  );
}