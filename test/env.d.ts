// Test-only ambient declarations.
//
// The Worker's Env is already declared globally in worker-configuration.d.ts,
// so tests can reference `Env` directly. No additional augmentation needed at
// this stage — keeping the file as a placeholder so the vitest pool picks up
// any future test-only types here without restructuring.

export {};
