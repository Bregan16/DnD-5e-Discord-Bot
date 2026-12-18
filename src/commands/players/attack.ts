import {
	ChatInputCommandInteraction,
	MessageFlags, ModalSubmitInteraction,
	SlashCommandBuilder,
} from 'discord.js';
import { doAttackRoll, doDamageRoll } from '../../utility/chracterUtils';
import { getWeapon } from '../../utility';
import {
	createBonusMaldsRespondsData,
	getBuffModal,
} from '../../utility/discordUi';
import {
	CUSTOM_COMMAND_SPLIT,
	MELEE_WEAPON_LIST,
	RANGED_WEAPON_LIST,
	SLASH_COMMAND_LIST,
} from '../../utility/const';

const weaponChoices = [...MELEE_WEAPON_LIST, ...RANGED_WEAPON_LIST];

const getWeaponIndex = (name: string) => name.toLowerCase().replace(/\s+/g, '-');

export default {
	data: new SlashCommandBuilder()
		.setName(SLASH_COMMAND_LIST.ATTACK)
		.setDescription('Roll a weapon attack.')
		.addStringOption(option =>
			option
				.setName('melee')
				.setDescription('Select a melee weapon to attack with.')
				.setRequired(false)
				.addChoices(...MELEE_WEAPON_LIST))
		.addStringOption(option =>
			option
				.setName('ranged')
				.setDescription('Select a ranged weapon to attack with.')
				.setRequired(false)
				.addChoices(...RANGED_WEAPON_LIST))
		.addStringOption(option =>
			option
				.setName('melee_bonus')
				.setDescription('Select a melee weapon to attack with and than a Bonus/Malus.')
				.setRequired(false)
				.addChoices(...MELEE_WEAPON_LIST))
		.addStringOption(option =>
			option
				.setName('ranged_bonus')
				.setDescription('Select a ranged weapon to attack with and than a Bonus/Malus.')
				.setRequired(false)
				.addChoices(...RANGED_WEAPON_LIST)),

	async execute(
		interaction: ChatInputCommandInteraction,
		discordClient: DiscordClient,
	) {
		const character = discordClient.characters
			.get(interaction.user.username)?.character;
		if (!character) {
			await interaction.reply({
				content: 'No character found for your Discord account.',
				flags: MessageFlags.Ephemeral,
			});
			return;
		}
		const isDungeonMaster = character.basicInfo.isDungeonMaster;

		if (interaction.options.data.length === 0) {
			await interaction.reply({
				content: 'No weapon selected.',
				flags: MessageFlags.Ephemeral,
			});
			return;
		}

		let attackType = interaction.options.data[0].name;
		let withBonusMalus = false;
		const weaponType = interaction.options.data[0].value as string;
		if (attackType.includes('_bonus')) {
			attackType = attackType.replace('_bonus', '');
			withBonusMalus = true;
		}

		const weaponChoice = weaponChoices.find(({ value }) => value === weaponType);
		if (!weaponChoice) {
			await interaction.reply({
				content: 'The selected weapon is not recognized.',
				flags: MessageFlags.Ephemeral,
			});
			return;
		}

		const selectedWeapon = weaponChoice.value.toLowerCase();
		const weaponInBag = character.weapons.find(
			entry => entry.name.toLocaleLowerCase() === selectedWeapon
				|| entry.name.toLocaleLowerCase() === weaponChoice.name.toLocaleLowerCase(),
		);

		if (!weaponInBag && !isDungeonMaster) {
			await interaction.reply({
				content: `You don't have a ${weaponChoice.name}.`,
				flags: MessageFlags.Ephemeral,
			});
			return;
		}
		const weaponData = await this.loadWeapon(interaction, weaponChoice.name);
		if (!weaponData) {
			await interaction.reply({
				content: 'No data for selected weapon.',
				flags: MessageFlags.Ephemeral,
			});
			return;
		}
		if (!withBonusMalus) {
			await interaction.deferReply();
			console.log('## ', attackType, weaponType);
			const rollResult = doAttackRoll(character, weaponData, weaponInBag);
			const isExtraAttack = false; // If extra attack with a Light weapon
			const damageRollResult = doDamageRoll(character, weaponData, weaponInBag, !isExtraAttack);
			const content = `${character?.basicInfo.name}, **attack** with a ${weaponData.name}, the result is: **${rollResult.rendered}**, damage: **${damageRollResult.rendered}**`;
			await this.output(interaction, content);
		} else {
			const commandName = interaction.commandName;
			const modal = await getBuffModal(`${CUSTOM_COMMAND_SPLIT}${commandName}_${weaponData.name}`);
			await interaction.showModal(modal);
		}
	},

	async responds(interaction: ModalSubmitInteraction, discordClient: DiscordClient, options:RespondsOption) {
		console.log('## options', options);
		const {
			userName,
			isDebuff,
			rollOptions,
			diceBonusMalus,
			flatBonusMalus,
			advantageDisadvantage,
		} = createBonusMaldsRespondsData(interaction, options);

		const char = discordClient?.characters?.get(userName);
		const character = char?.character;
		if (!character) {
			await interaction.reply({
				content: 'No character found for your Discord account.',
				flags: MessageFlags.Ephemeral,
			});
			return;
		}
		const isDungeonMaster = character.basicInfo.isDungeonMaster;

		const weaponInBag = character?.weapons.find(
			entry => entry.name.toLocaleLowerCase() === options.weapon.toLocaleLowerCase(),
		);

		const weaponChoice = weaponChoices.find(choice =>
			choice.value.toLowerCase() === options.weapon.toLowerCase()
			|| choice.name.toLowerCase() === options.weapon.toLowerCase(),
		);
		if (!weaponChoice) {
			await interaction.reply({ content: 'The selected weapon is not recognized.', flags: MessageFlags.Ephemeral });
			return;
		}

		if (!weaponInBag && !isDungeonMaster) {
			await interaction.reply({
				content: `You don't have a ${weaponChoice.name}.`,
				flags: MessageFlags.Ephemeral,
			});
			return;
		}
		await interaction.deferReply();
		const weaponData = await this.loadWeapon(interaction, weaponChoice.name);
		if (!weaponData) {
			await interaction.reply({
				content: 'No data for selected weapon.',
				flags: MessageFlags.Ephemeral,
			});
			return;
		}
		console.log('## ddd', rollOptions, diceBonusMalus, flatBonusMalus, advantageDisadvantage);
		const rollResult = doAttackRoll(character, weaponData, weaponInBag, rollOptions);
		const isExtraAttack = false; // If extra attack with a Light weapon
		const damageRollResult = doDamageRoll(character, weaponData, weaponInBag, !isExtraAttack);

		let content = '';
		if (diceBonusMalus.length === 0 && flatBonusMalus.length === 0) {
			content = `${character?.basicInfo.name}, **attack** with a ${weaponData?.name}${advantageDisadvantage !== 'no' ? ' and with ' + advantageDisadvantage : ''}, the result is: **${rollResult.rendered}**, damage: **${damageRollResult.rendered}**`;
		}
		else {
			content = `${character?.basicInfo.name}, **attack** with a ${weaponData?.name} with a ${isDebuff ? 'de' : ''}buff of ${rollOptions.buff} ${rollOptions.buffDice}, ${advantageDisadvantage !== 'no' ? 'and ' + advantageDisadvantage + ', ' : ''}the result is: **${rollResult.rendered}**, damage: **${damageRollResult.rendered}**`;
		}
		await this.output(interaction, content);
	},

	async loadWeapon(interaction: ChatInputCommandInteraction | ModalSubmitInteraction, name: string) {
		try {
			const weaponData = await getWeapon(getWeaponIndex(name));
			if (!weaponData?.damage) {
				await interaction.editReply({ content: `Weapon data for ${name} is unavailable.` });
				return null;
			}
			return weaponData;
		}
		catch (error) {
			console.error('Failed to fetch weapon data:', error);
			await interaction.editReply({ content: 'Weapon information is currently unavailable. Please try again later.' });
			return null;
		}
	},

	async output(interaction: ChatInputCommandInteraction | ModalSubmitInteraction, content: string) {
		try {
			await interaction.editReply({
				content,
				components: [],
			});
		}
		catch (error) {
			console.error('Error during confirmation:', error);
			await interaction.editReply({
				content: 'Confirmation not received within 1 minute, cancelling',
				components: [],
			});
		}
	},
};
