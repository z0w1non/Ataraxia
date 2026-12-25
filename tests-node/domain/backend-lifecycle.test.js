import test from 'node:test';
import assert from 'node:assert/strict';
import { backendModes, backendConditions, validateBackendDescriptor, validateBackendInspection,
  canLaunchBackend, canStartBackend } from '../../src/domain/backend-lifecycle.js';

test('backend ownership and availability determine launch eligibility', () => {
  assert.deepEqual(backendModes.filter(canLaunchBackend), ['managed', 'configured']);
  assert.deepEqual(backendConditions.filter(canStartBackend), ['available', 'update_available']);
});

test('backend descriptors and inspections reject invalid or duplicate values', () => {
  const descriptor = { id: 'example', mode: 'managed', capabilities: ['image'], version: null, storageRef: null };
  const validated = validateBackendDescriptor(descriptor);
  descriptor.capabilities.push('audio');
  assert.deepEqual(validated.capabilities, ['image']);
  assert.throws(() => validateBackendDescriptor({ ...descriptor, capabilities: ['image', 'image'] }), TypeError);
  assert.throws(() => validateBackendInspection({ condition: 'unknown' }), TypeError);
  assert.throws(() => validateBackendInspection({ condition: 'available', storageRef: 'bad\nref' }), TypeError);
});
