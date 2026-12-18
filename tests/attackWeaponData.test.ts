import { jest } from '@jest/globals';
import { ChatInputCommandInteraction, ModalSubmitInteraction } from 'discord.js';
import attackCommand from '../src/commands/players/attack';
import { doAttackRoll, doDamageRoll } from '../src/utility/chracterUtils';
import type { WeaponData } from '../src/utility/weaponDataUtils';

const ownedWeapon = {
	name: 'Light Hammer', displayName: 'Light Hammer +1', proficiency: 'Martial',
	damage: '9d12', magic: 1, properties: [],
} as WeaponEntry;
const character = {
	basicInfo: { name: 'Hero', proficiencyBonus: 2 },
	abilityScores: { strength: { modifier: 1 }, dexterity: { modifier: 3 } },
	combatStats: { weapon_proficiencies: { Simple: true, Martial: false } },
	weapons: [ownedWeapon],
} as CharacterEntry['character'];
const weapon: WeaponData = {
	__typename: 'Weapon', index: 'light-hammer', name: 'Light Hammer', description: null,
	equipment_categories: [
		{ index: 'simple-weapons', name: 'Simple Weapons' },
		{ index: 'melee-weapons', name: 'Melee Weapons' },
	],
	cost: { quantity: 2, unit: 'gp' }, weight: 2,
	properties: [{ index: 'finesse', name: 'Finesse' }],
	damage: { damage_dice: '1d4', damage_type: { index: 'bludgeoning', name: 'Bludgeoning' } },
	two_handed_damage: null, range: { normal: 5, long: null }, throw_range: { normal: 20, long: 60 },
};
const client = { characters: new Map([['player', { character }]]) } as unknown as DiscordClient;

describe('weapon rolls', () => {
	it('uses API damage, finesse and proficiency while retaining the magic bonus', () => {
		expect(doAttackRoll(character, weapon, ownedWeapon).notation).toContain('+3 +2 +1');
		expect(doDamageRoll(character, weapon, ownedWeapon).notation).toBe('1d4 +3 +0 +1');
		expect(doDamageRoll(character, weapon, ownedWeapon, false).notation).toBe('1d4 +0 +0 +1');
	});

	it('uses dexterity for ranged weapons and skips untrained proficiency', () => {
		const ranged = {
			...weapon, properties: null,
			equipment_categories: [{ index: 'ranged-weapons', name: 'Ranged Weapons' }, { index: 'martial-weapons', name: 'Martial Weapons' }],
		};
		expect(doAttackRoll(character, ranged, ownedWeapon, { advantage: 'advantage', buff: '+2', buffDice: '' }).notation)
			.toBe('2d20kh1 +2  +3 +0 +1');
	});

	it('uses strength for a melee weapon without finesse', () => {
		const melee = { ...weapon, properties: null };
		expect(doAttackRoll(character, melee, ownedWeapon, { advantage: 'disadvantage', buff: '', buffDice: '' }).notation)
			.toBe('2d20kl1   +1 +2 +1');
		expect(doDamageRoll(character, melee, ownedWeapon).notation).toBe('1d4 +1 +0 +1');
	});

	it('rejects missing damage data', () => {
		expect(() => doDamageRoll(character, { ...weapon, damage: null }, ownedWeapon)).toThrow('No damage data');
	});
});

describe('/attack weapon data', () => {
	afterEach(() => jest.restoreAllMocks());

	it('shows the bonus modal without awaiting a weapon lookup', async () => {
		const fetchMock = jest.spyOn(globalThis, 'fetch');
		const interaction = {
			user: { username: 'player' }, commandName: 'attack',
			options: { data: [{ name: 'melee_bonus', value: 'light-hammer' }] },
			showModal: jest.fn<ChatInputCommandInteraction['showModal']>(),
		};
		await attackCommand.execute(interaction as unknown as ChatInputCommandInteraction, client);
		expect(interaction.showModal).toHaveBeenCalled();
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('uses API data for normal and modal attacks', async () => {
		const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
			new Response(JSON.stringify({ data: { equipment: weapon } })),
		);
		const interaction = {
			user: { username: 'player' }, commandName: 'attack',
			options: { data: [{ name: 'melee', value: 'light-hammer' }] },
			deferReply: jest.fn<ChatInputCommandInteraction['deferReply']>(),
			editReply: jest.fn<ChatInputCommandInteraction['editReply']>(),
		};
		await attackCommand.execute(interaction as unknown as ChatInputCommandInteraction, client);
		const body = fetchMock.mock.calls[0][1]?.body;
		if (typeof body !== 'string') throw new Error('Expected GraphQL request body');
		expect(JSON.parse(body).variables).toEqual({ index: 'light-hammer' });
		expect(interaction.editReply).toHaveBeenCalledWith(expect.objectContaining({
			content: expect.stringContaining('1d4'),
		}));

		const modal = {
			user: { username: 'player' },
			fields: { getStringSelectValues: () => [], getRadioGroup: () => 'no' },
			deferReply: jest.fn<ModalSubmitInteraction['deferReply']>(),
			editReply: jest.fn<ModalSubmitInteraction['editReply']>(),
		};
		await attackCommand.responds(
			modal as unknown as ModalSubmitInteraction, client,
			{ weapon: 'Light Hammer', ability: '', skill: '' },
		);
		expect(modal.editReply).toHaveBeenCalledWith(expect.objectContaining({
			content: expect.stringContaining('1d4'),
		}));
	});

	it('reports an API failure in the deferred reply', async () => {
		jest.spyOn(console, 'error').mockImplementation(() => {});
		jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('API unavailable'));
		const daggerCharacter = { ...character, weapons: [{ ...ownedWeapon, name: 'dagger' }] };
		const daggerClient = { characters: new Map([['player', { character: daggerCharacter }]]) } as unknown as DiscordClient;
		const interaction = {
			user: { username: 'player' },
			options: { data: [{ name: 'melee', value: 'dagger' }] },
			deferReply: jest.fn<ChatInputCommandInteraction['deferReply']>(),
			editReply: jest.fn<ChatInputCommandInteraction['editReply']>(),
		};
		await attackCommand.execute(interaction as unknown as ChatInputCommandInteraction, daggerClient);
		expect(interaction.editReply).toHaveBeenCalledWith({
			content: 'Weapon information is currently unavailable. Please try again later.',
		});
	});

	it('reports unavailable weapon data', async () => {
		jest.spyOn(globalThis, 'fetch').mockResolvedValue(
			new Response(JSON.stringify({ data: { equipment: null } })),
		);
		const maceCharacter = { ...character, weapons: [{ ...ownedWeapon, name: 'mace' }] };
		const maceClient = { characters: new Map([['player', { character: maceCharacter }]]) } as unknown as DiscordClient;
		const interaction = {
			user: { username: 'player' },
			options: { data: [{ name: 'melee', value: 'mace' }] },
			deferReply: jest.fn<ChatInputCommandInteraction['deferReply']>(),
			editReply: jest.fn<ChatInputCommandInteraction['editReply']>(),
		};
		await attackCommand.execute(interaction as unknown as ChatInputCommandInteraction, maceClient);
		expect(interaction.editReply).toHaveBeenCalledWith({ content: 'Weapon data for Mace is unavailable.' });
	});
});
