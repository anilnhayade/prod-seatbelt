# Throwaway demo

```bash
npx prod-seatbelt demo
```

The demo creates a temporary directory with invented data. It walks through:

1. `DROP TABLE` against the live database name (blocked)
2. A live file copy with no backup (blocked)
3. A recorded backup
4. The same copy (asks for approval)
5. Human approval with a rollback note (allowed)
6. Post-change verification
7. Rollback note and the audit log

Nothing in the demo talks to a real server.

The README GIF is rendered from [`docs/demo.tape`](../../docs/demo.tape).
