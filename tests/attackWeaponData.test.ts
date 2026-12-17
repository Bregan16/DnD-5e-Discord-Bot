import { jest } from '@jest/globals';
import { ChatInputCommandInteraction } from 'discord.js';
import attackCommand from '../src/commands/players/attack';

describe('/attack weapon data logging', () => {
	afterEach(() => jest.restoreAllMocks());

	const runAttack = async () => {
		const interaction = {
			user: { username: 'player' },
			commandName: 'attack',
			options: { data: [{ name: 'melee_bonus', value: 'lightHammer' }] },
			showModal: jest.fn<ChatInputCommandInteraction['showModal']>(),
		};
		const client = {
			characters: new Map([['player', {
				character: { weapons: [{ name: 'Light Hammer' }] },
			}]]),
		};
		await attackCommand.execute(
			interaction as unknown as ChatInputCommandInteraction,
			client as unknown as DiscordClient,
		);
		expect(interaction.showModal).toHaveBeenCalled();
	};

	it('logs weapon data using the API index without delaying the modal', async () => {
		const log = jest.spyOn(console, 'log').mockImplementation(() => {});
		let resolveFetch: (response: Response) => void = () => { throw new Error('Fetch not started'); };
		const fetchMock = jest.spyOn(globalThis, 'fetch').mockImplementation(
			() => new Promise(resolve => { resolveFetch = resolve; }),
		);

		await runAttack();
		const body = fetchMock.mock.calls[0][1]?.body;
		if (typeof body !== 'string') throw new Error('Expected GraphQL request body');
		expect(JSON.parse(body).variables).toEqual({ index: 'light-hammer' });
		resolveFetch(new Response(JSON.stringify({
			data: { equipment: { __typename: 'Weapon', name: 'Light Hammer' } },
		})));
		await new Promise(resolve => setImmediate(resolve));
		expect(log).toHaveBeenCalledWith('## weapon data', {
			__typename: 'Weapon',
			name: 'Light Hammer',
		});
	});

	it('logs lookup failures without blocking the attack', async () => {
		jest.spyOn(console, 'log').mockImplementation(() => {});
		const errorLog = jest.spyOn(console, 'error').mockImplementation(() => {});
		const error = new Error('API unavailable');
		jest.spyOn(globalThis, 'fetch').mockRejectedValue(error);

		await runAttack();
		await new Promise(resolve => setImmediate(resolve));
		expect(errorLog).toHaveBeenCalledWith('Failed to fetch weapon data:', error);
	});
});
