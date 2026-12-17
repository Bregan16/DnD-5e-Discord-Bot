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

		const weaponChoice = [...MELEE_WEAPON_LIST, ...RANGED_WEAPON_LIST]
			.find(({ value }) => value === weaponType);
		if (!weaponChoice) {
			await interaction.reply({
				content: 'The selected weapon is not recognized.',
				flags: MessageFlags.Ephemeral,
			});
			return;
		}

		const weapon = character.weapons.find(
			entry => entry.name.toLocaleLowerCase() === weaponChoice.name.toLocaleLowerCase(),
		);

		console.log('## ', attackType, weaponType);
		const weaponIndex = weaponChoice.value.toLowerCase();
		void getWeapon(weaponIndex)
			.then(weaponData => console.log('## weapon data', weaponData))
			.catch(error => console.error('Failed to fetch weapon data:', error));

		if (!weapon) {
			await interaction.reply({
				content: `You don't have a ${weaponChoice.name}.`,
				flags: MessageFlags.Ephemeral,
			});
			return;
		}

		if (!withBonusMalus) {
			const userName = interaction.user.username;
			const char = discordClient?.characters?.get(userName);
			const character = char?.character;
			const rollResult = doAttackRoll(character, weaponType);
			const isExtraAttack = false; // If extra attack with a Light weapon
			const damageRollResult = doDamageRoll(character, weaponType, !isExtraAttack);
			const content = `${character?.basicInfo.name}, **attack** with a ${weapon.displayName}, the result is: **${rollResult.rendered}**, damage: **${damageRollResult.rendered}**`;
			await this.output(interaction, content);
		} else {
			const commandName = interaction.commandName;
			const modal = await getBuffModal(`${CUSTOM_COMMAND_SPLIT}${commandName}_${weapon.name}`);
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
		console.log('## ddd', rollOptions, diceBonusMalus, flatBonusMalus, advantageDisadvantage);
		const rollResult = doAttackRoll(character, options.weapon, rollOptions);
		const isExtraAttack = false; // If extra attack with a Light weapon
		const damageRollResult = doDamageRoll(character, options.weapon, !isExtraAttack);

		const weapon = character?.weapons.find(
			entry => entry.name.toLocaleLowerCase() === options.weapon.toLocaleLowerCase(),
		);

		let content = '';
		if (diceBonusMalus.length === 0 && flatBonusMalus.length === 0) {
			content = `${character?.basicInfo.name}, **attack** with a ${weapon?.displayName}${advantageDisadvantage !== 'no' ? ' and with ' + advantageDisadvantage : ''}, the result is: **${rollResult.rendered}**, damage: **${damageRollResult.rendered}**`;
		}
		else {
			content = `${character?.basicInfo.name}, **attack** with a ${weapon?.displayName} with a ${isDebuff ? 'de' : ''}buff of ${rollOptions.buff} ${rollOptions.buffDice}, ${advantageDisadvantage !== 'no' ? 'and ' + advantageDisadvantage + ', ' : ''}the result is: **${rollResult.rendered}**, damage: **${damageRollResult.rendered}**`;
		}
		await this.output(interaction, content);
	},

	async output(interaction: ChatInputCommandInteraction | ModalSubmitInteraction, content: string) {
		try {
			await interaction.reply({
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
