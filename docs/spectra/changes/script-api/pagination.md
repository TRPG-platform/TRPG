# Script pagination

GET /api/v1/scripts accepts page (default 1, maximum 1000000) and pageSize (default 4, maximum 100). Both must be positive base-10 integer strings without leading zeros. Invalid, duplicate, fractional, empty or out-of-range values return 400 validation.

The response is {items,page,pageSize,total}. Offset is (page-1)*pageSize; total counts all matching owner-scoped records before pagination. Existing filter and deterministic updatedAt/createdAt plus id sorting are preserved. Pages beyond the result set return an empty items array with the matching total. The frontend continues using the default 4 so its current filters and layout are unchanged.

Tests use copies of the seventh-passenger fixture with distinct UUIDs; no live database writes.
