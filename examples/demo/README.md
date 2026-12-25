# Throwaway demo

```bash
npx prod-seatbelt demo
```

The demo creates a temporary directory with invented data. It walks through:

1. A read-only command (allowed)
2. `DROP TABLE` against the live database name (blocked)
3. A live file copy with no backup (blocked)
4. The same copy after a recorded backup (asks for approval)
5. The copy after `approve` (allowed)
6. Post-change verification and the rollback note

Nothing in the demo talks to a real server.
