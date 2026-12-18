import GraphQLClient from './graphQLClient';

type NamedReference = {
	index: string;
	name: string;
};

type WeaponDamage = {
	damage_dice: string;
	damage_type: NamedReference | null;
};

export type WeaponData = {
	__typename: 'Weapon';
	index: string;
	name: string;
	description: string[] | null;
	equipment_categories: NamedReference[];
	cost: { quantity: number; unit: string };
	weight: number | null;
	properties: NamedReference[] | null;
	damage: WeaponDamage | null;
	two_handed_damage: WeaponDamage | null;
	range: { normal: number; long: number | null } | null;
	throw_range: { normal: number; long: number } | null;
};

type WeaponQueryResult = {
	equipment: WeaponData | {
		__typename: 'AdventuringGear' | 'Ammunition' | 'Armor' | 'Pack' | 'Tool';
	} | null;
};

const weaponQuery = `
	query GetWeapon($index: String!) {
		equipment(index: $index) {
			__typename
			... on Weapon {
				index
				name
				description
				equipment_categories { index name }
				cost { quantity unit }
				weight
				properties { index name }
				damage { damage_dice damage_type { index name } }
				two_handed_damage { damage_dice damage_type { index name } }
				range { normal long }
				throw_range { normal long }
			}
		}
	}`;
const weaponStore: Record<string, WeaponData> = {};

export async function getWeapon(index: string): Promise<WeaponData | null> {
	if (!index.trim()) {
		throw new Error('Weapon index must not be empty');
	}

	if (weaponStore[index]) {
		console.log('## weaponData from store', weaponStore[index]?.name );
		return weaponStore[index];
	}

	const result = await GraphQLClient<WeaponQueryResult>(weaponQuery, false, { index });
	const weaponData = result.equipment?.__typename === 'Weapon' ? result.equipment : null;
	if (weaponData) {
		weaponStore[index] = weaponData;
	}
	console.log('## weaponData from GraphQLClient', weaponData?.name );
	return weaponData;
}
