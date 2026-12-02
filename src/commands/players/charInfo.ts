import {
	APIEmbedField,
	ChatInputCommandInteraction,
	SlashCommandBuilder,
	MessageFlags,
} from 'discord.js';
import { SLASH_COMMAND_LIST } from '../../utility/const';

const createField = (props: CreateFieldProps): APIEmbedField => {
	const {
		fieldName,
		fieldValues,
		isInline = true,
		valueFormatting = '`',
		keyFormatting = '__',
	} = props;
	return {
		name: `${keyFormatting}${fieldName}${keyFormatting}`,
		value: fieldValues.filter(kv => kv !== null).map(kv => `${kv.key}${kv.value ? ':' : ''} ${kv.value ? `${valueFormatting}${kv.value}${valueFormatting}` : ''}  
`).join(''),
		inline: isInline,
	};
};

const createEmbedFromCharacter = (character: CharacterEntry['character'] | undefined) => {
	const embed = {
		color: 0x0099ff,
		title: `__**${character?.basicInfo.name}**__ Level ${character?.basicInfo.level} (${character?.basicInfo.class})`,
		fields: [] as APIEmbedField[],
	};
	const proficiencyBonus = character?.basicInfo.proficiencyBonus ?? 0;
	const str = character?.abilityScores.strength;
	const dex = character?.abilityScores.dexterity;
	const con = character?.abilityScores.constitution;
	const int = character?.abilityScores.intelligence;
	const wis = character?.abilityScores.wisdom;
	const cha = character?.abilityScores.charisma;

	embed.fields.push(createField({
		fieldName: 'Ability Scores',
		fieldValues: [
			{ key: '💪 St', value: `${str?.totalScore} (${(str?.modifier ?? 0)})` },
			{ key: '🖐  De', value: `${dex?.totalScore} (${(dex?.modifier ?? 0)})` },
			{ key: '🕺 Co', value: `${con?.totalScore} (${(con?.modifier ?? 0)})` },
			{ key: '🧠 In', value: `${int?.totalScore} (${(int?.modifier ?? 0)})` },
			{ key: '👁️‍🗨️ Wi', value: `${wis?.totalScore} (${(wis?.modifier ?? 0)})` },
			{ key: '💋 Ch', value: `${cha?.totalScore} (${(cha?.modifier ?? 0)})` },
		],
		isInline: true,
	}));
	const strPro = character?.proficiencies.savingThrows.strength.isProficient ?? false;
	const dexPro = character?.proficiencies.savingThrows.dexterity.isProficient ?? false;
	const conPro = character?.proficiencies.savingThrows.constitution.isProficient ?? false;
	const intPro = character?.proficiencies.savingThrows.intelligence.isProficient ?? false;
	const wisPro = character?.proficiencies.savingThrows.wisdom.isProficient ?? false;
	const chaPro = character?.proficiencies.savingThrows.charisma.isProficient ?? false;
	embed.fields.push(createField({
		fieldName: 'Saving Throw',
		fieldValues: [
			{ key: '💪 St', value: `${(str?.modifier ?? 0) + (strPro ? proficiencyBonus : 0)}${(strPro ? '*' : '')}` },
			{ key: '🖐  De', value: `${(dex?.modifier ?? 0) + (dexPro ? proficiencyBonus : 0)}${(dexPro ? '*' : '')}` },
			{ key: '🕺 Co', value: `${(con?.modifier ?? 0) + (conPro ? proficiencyBonus : 0)}${(conPro ? '*' : '')}` },
			{ key: '🧠 In', value: `${(int?.modifier ?? 0) + (intPro ? proficiencyBonus : 0)}${(intPro ? '*' : '')}` },
			{ key: '👁️‍🗨️ Wi', value: `${(wis?.modifier ?? 0) + (wisPro ? proficiencyBonus : 0)}${(wisPro ? '*' : '')}` },
			{ key: '💋 Ch', value: `${(cha?.modifier ?? 0) + (chaPro ? proficiencyBonus : 0)}${(chaPro ? '*' : '')}` },
		],
		isInline: true,
	}));
	const maximumHP = character?.hitPoints.maximumHP ?? 0;
	const speed = character?.armorAndDefense.speed.value ?? 0;
	embed.fields.push(createField({
		fieldName: 'General stats',
		fieldValues: [
			{ key: 'Hitpoints', value: maximumHP },
			{ key: 'Speed', value: speed },
		],
		isInline: true,
	}));
	const armorClass = 10 + ((character?.armorAndDefense?.armor?.armorClassBonus ?? 0) + (dex?.modifier ?? 0));
	const armor = character?.armorAndDefense.armor?.name ?? 'None';
	const shieldEntry = character?.armorAndDefense.shield;
	const shield = typeof shieldEntry === 'string' ? shieldEntry : shieldEntry?.name ?? 'None';
	const weapons = character?.weapons ?? [];

	embed.fields.push(createField({
		fieldName: 'Combat stats',
		fieldValues: [
			{ key: 'AC', value: armorClass },
			{ key: 'Armor', value: armor },
			{ key: 'Shield', value: shield },
			{ key: 'Weapons', value: weapons.map(weapon => weapon.displayName).join(', ') },
		],
		isInline: true,
	}));
	return [embed];
};

export default {
	data: new SlashCommandBuilder()
		.setName(SLASH_COMMAND_LIST.CHAR_INFO)
		.setDescription('Get character information!')
		.addSubcommand(subcommand =>
			subcommand
				.setName('info')
				.setDescription('Charakterinfo')),

	async execute(
		interaction: ChatInputCommandInteraction,
		discordClient: DiscordClient,
	) {
		if (!interaction.isChatInputCommand()) return;
		if (interaction.commandName === SLASH_COMMAND_LIST.CHAR_INFO) {
			const subcommand = interaction.options.getSubcommand();
			const char = discordClient?.characters?.get(interaction.user.username)?.character;
			const embeds = createEmbedFromCharacter(char);
			try {
				const content = `The subcommand is **${subcommand}**`;
				await interaction.reply({
					content,
					embeds,
					flags: MessageFlags.Ephemeral,
				});
			}
			catch (error) {
				console.error('Error during confirmation:', error);
				await interaction.editReply({
					content: 'Confirmation not received within 1 minute, cancelling',
					components: [],
				});
			}
		}
	},
};
