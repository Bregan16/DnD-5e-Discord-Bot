import { jest } from '@jest/globals';
import { getWeapon } from '../src/utility/weaponDataUtils';

describe('getWeapon', () => {
	afterEach(() => jest.restoreAllMocks());

	it('requests a weapon by index and returns its data', async () => {
		const weapon = {
			__typename: 'Weapon',
			index: 'longsword',
			name: 'Longsword',
			description: null,
			equipment_categories: [{ index: 'weapons', name: 'Weapons' }],
			cost: { quantity: 15, unit: 'gp' },
			weight: 3,
			properties: [{ index: 'versatile', name: 'Versatile' }],
			damage: { damage_dice: '1d8', damage_type: { index: 'slashing', name: 'Slashing' } },
			two_handed_damage: null,
			range: { normal: 5, long: null },
			throw_range: null,
		};
		const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
			new Response(JSON.stringify({ data: { equipment: weapon } })),
		);

		await expect(getWeapon('longsword')).resolves.toEqual(weapon);
		expect(fetchMock).toHaveBeenCalledWith(
			'https://www.dnd5eapi.co/graphql/2024',
			expect.objectContaining({ method: 'POST' }),
		);
		const body = fetchMock.mock.calls[0][1]?.body;
		if (typeof body !== 'string') throw new Error('Expected GraphQL request body');
		expect(JSON.parse(body)).toEqual({
			query: expect.stringContaining('equipment(index: $index)'),
			variables: { index: 'longsword' },
		});
	});

	it.each([null, { __typename: 'Armor' }])('returns null for non-weapons: %s', async equipment => {
		jest.spyOn(globalThis, 'fetch').mockResolvedValue(
			new Response(JSON.stringify({ data: { equipment } })),
		);
		await expect(getWeapon('unknown')).resolves.toBeNull();
	});

	it('propagates GraphQL errors', async () => {
		jest.spyOn(globalThis, 'fetch').mockResolvedValue(
			new Response(JSON.stringify({ errors: [{ message: 'API error' }] })),
		);
		await expect(getWeapon('unavailable-weapon')).rejects.toThrow('API error');
	});

	it('rejects an empty index without making a request', async () => {
		const fetchMock = jest.spyOn(globalThis, 'fetch');
		await expect(getWeapon('  ')).rejects.toThrow('Weapon index must not be empty');
		expect(fetchMock).not.toHaveBeenCalled();
	});
});
