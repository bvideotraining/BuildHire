import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const PHASE_COPY_PATTERN = /\bPhase\s*0?[1-9]\b|المرحلة\s*(?:0?[1-9]|الخامسة)/;

const USER_FACING_FILES = [
  'src/App.tsx',
  'src/data/productPlan.ts',
  'src/db/seedSettingsData.ts',
  'src/components/phase5/JobFeed.tsx',
  'src/components/phase5/JobDetailAndApply.tsx',
  'src/components/phase7/HiringPipelineBoard.tsx',
  'src/components/settings/SettingsCenter.tsx',
  'src/components/career/CareerHubWorkspace.tsx',
];

describe('Commercial Product Copy Cleanliness (#9)', () => {
  it('contains zero internal Phase 01-09 or المرحله numbering in user-facing copy', () => {
    const root = process.cwd();
    const violations: string[] = [];

    for (const relPath of USER_FACING_FILES) {
      const content = fs.readFileSync(path.join(root, relPath), 'utf-8');
      const lines = content.split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (PHASE_COPY_PATTERN.test(line)) {
          violations.push(`${relPath}:${idx + 1}: ${line.trim()}`);
        }
      });
    }

    assert.deepEqual(violations, []);
  });

  it('restricts phase1, phase2, and phase3 views in App.tsx strictly to verified admins', () => {
    const appSource = fs.readFileSync(path.join(process.cwd(), 'src/App.tsx'), 'utf-8');
    assert.match(
      appSource,
      /!isAdmin\s*&&\s*\(activePhase === 'phase1'\s*\|\|\s*activePhase === 'phase2'\s*\|\|\s*activePhase === 'phase3'\)/
    );
    assert.match(appSource, /activePhase === 'phase3' && isAdmin/);
    assert.match(appSource, /activePhase === 'phase2' && isAdmin/);
    assert.match(appSource, /activePhase === 'phase1' && isAdmin/);
  });
});
