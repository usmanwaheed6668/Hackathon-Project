import { useMemo } from 'react';

export function usePagination({ total = 0, page = 1, pageSize = 10 }) {
  return useMemo(() => {
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const startItem = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
    const endItem = Math.min(total, safePage * pageSize);

    return {
      totalPages,
      currentPage: safePage,
      startItem,
      endItem,
      hasPrev: safePage > 1,
      hasNext: safePage < totalPages,
    };
  }, [total, page, pageSize]);
}
