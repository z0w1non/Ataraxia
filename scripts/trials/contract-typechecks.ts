import { assessMediaCapacity } from '../../src/domain/media-capacity.js';
import type { MediaCapacityRequirements, MediaCapacitySnapshot } from '../../src/domain/media-capacity-types.js';
import { assertDesktopPackageTarget } from '../../src/application/desktop-package-target.js';
import { validateBackendDescriptor } from '../../src/domain/backend-lifecycle.js';

validateBackendDescriptor({ id: 'local', mode: 'managed', capabilities: [], version: null, storageRef: null });
// @ts-expect-error 未定義の実行方式を許可しない
validateBackendDescriptor({ id: 'local', mode: 'unrestricted', capabilities: [], version: null, storageRef: null });

declare const snapshot: MediaCapacitySnapshot;
declare const requirements: MediaCapacityRequirements;
assessMediaCapacity(snapshot, requirements);
// @ts-expect-error 容量条件の欠落を検出する
assessMediaCapacity(snapshot, { ram_bytes: 1 });
// @ts-expect-error GPUの空き容量には文字列を指定できない
assessMediaCapacity({ ...snapshot, gpus: [{ id: 'a', name: 'a', free_bytes: '1', total_bytes: null }] }, requirements);

assertDesktopPackageTarget({ platform: 'win32', architecture: 'x64', temporarySmoke: false });
// @ts-expect-error 配布方式の判定を省略できない
assertDesktopPackageTarget({ platform: 'win32', architecture: 'x64' });
