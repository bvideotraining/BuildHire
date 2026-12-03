import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DROPDOWNS,
  DROPDOWN_LIST_META,
  getDropdownOptionLabel,
  getVisibleDropdownOptions,
  normalizeDropdownsConfig,
  sanitizeDropdownListItems,
} from '../../src/lib/dropdownCatalog';

describe('Dropdown Catalog Helpers', () => {
  it('provides non-empty defaults for every editable dropdown list', () => {
    for (const meta of DROPDOWN_LIST_META) {
      const items = DEFAULT_DROPDOWNS[meta.key];
      assert.ok(Array.isArray(items), `${meta.key} should be an array`);
      assert.ok(items.length >= 1, `${meta.key} should have at least 1 default option`);
    }
  });

  it('sanitizes list items, preserves ordering, and falls back when empty', () => {
    const fallback = DEFAULT_DROPDOWNS.employmentTypes;
    assert.deepEqual(sanitizeDropdownListItems([], fallback), fallback);
    assert.deepEqual(sanitizeDropdownListItems(null, fallback), fallback);

    const sanitized = sanitizeDropdownListItems(
      [
        {
          id: 'bad id!@#',
          value: '  ROOFING_SPECIALIST ',
          labelEn: 'Roofing Specialist',
          labelAr: 'أخصائي عزل وأسقف',
          meta: 'field',
          visible: true,
          order: 2,
        },
        {
          id: 'opt-1',
          value: 'WATERPROOFING',
          labelEn: 'Waterproofing Engineer',
          labelAr: '',
          meta: 'field',
          visible: false,
          order: 1,
        },
      ],
      fallback
    );

    assert.equal(sanitized.length, 2);
    assert.equal(sanitized[0].value, 'WATERPROOFING');
    assert.equal(sanitized[0].labelAr, 'Waterproofing Engineer');
    assert.equal(sanitized[0].visible, false);
    assert.equal(sanitized[1].id, 'bad-id---');
    assert.equal(sanitized[1].value, 'ROOFING_SPECIALIST');
  });

  it('normalizes partial Firestore dropdown payloads safely', () => {
    const normalized = normalizeDropdownsConfig({
      cities: [
        {
          id: 'city-custom',
          value: 'New Delta',
          labelEn: 'New Delta',
          labelAr: 'الدلتا الجديدة',
          meta: 'EG',
          visible: true,
          order: 1,
        },
      ],
    });

    assert.equal(normalized.id, 'dropdowns');
    assert.equal(normalized.cities.length, 1);
    assert.equal(normalized.cities[0].value, 'New Delta');
    assert.equal(normalized.specializations.length, DEFAULT_DROPDOWNS.specializations.length);
  });

  it('filters visible options sorted by order and resolves localized labels case-insensitively', () => {
    const sample = [
      { id: '2', value: 'B', labelEn: 'Second', labelAr: 'الثاني', meta: '', visible: true, order: 2 },
      { id: '3', value: 'H', labelEn: 'Hidden', labelAr: 'مخفي', meta: '', visible: false, order: 0 },
      { id: '1', value: 'A', labelEn: 'First', labelAr: 'الأول', meta: '', visible: true, order: 1 },
    ];

    const visible = getVisibleDropdownOptions(sample);
    assert.deepEqual(
      visible.map((v) => v.value),
      ['A', 'B']
    );

    assert.equal(getDropdownOptionLabel(sample, 'a', 'en'), 'First');
    assert.equal(getDropdownOptionLabel(sample, 'a', 'ar'), 'الأول');
    assert.equal(getDropdownOptionLabel(sample, 'H', 'ar'), 'مخفي');
    assert.equal(getDropdownOptionLabel(sample, 'UNKNOWN', 'en', 'Fallback'), 'Fallback');
  });
});
