/**
 * SPDX-FileCopyrightText: (c) 2000 Liferay, Inc. https://liferay.com
 * SPDX-License-Identifier: LGPL-2.1-or-later OR LicenseRef-Liferay-DXP-EULA-2.0.0-2023-06
 */

import {translationsNormalizer} from 'frontend-js-components-web';

const PRIORITY_STEP = 1000;

export function fixLocaleKeys(name_i18n: {[key: string]: string}) {
	const newTranslationsObject: LocalizedValue<string> = {};

	for (const [key, value] of Object.entries(name_i18n)) {
		newTranslationsObject[
			key.replace(/-/g, '_') as Liferay.Language.Locale
		] = value;
	}

	return translationsNormalizer(newTranslationsObject);
}

/**
 * Returns the index, in the next order, of the entry that moved between two
 * orders of the same entries, or -1 when nothing moved.
 */
export function getMovedIndex(
	previousListTypeEntries: ListTypeEntry[],
	nextListTypeEntries: ListTypeEntry[]
) {
	const firstIndex = nextListTypeEntries.findIndex(
		({id}, index) => id !== previousListTypeEntries[index]?.id
	);

	if (firstIndex === -1) {
		return -1;
	}

	let lastIndex = nextListTypeEntries.length - 1;

	while (
		nextListTypeEntries[lastIndex].id ===
		previousListTypeEntries[lastIndex].id
	) {
		lastIndex--;
	}

	// An entry moved down ends at the last changed index, and an entry moved
	// up ends at the first one

	return nextListTypeEntries[lastIndex].id ===
		previousListTypeEntries[firstIndex].id
		? lastIndex
		: firstIndex;
}

/**
 * Returns the priority that places an entry between its two neighbors, or
 * null when no integer is left between them. The last entry goes one step
 * after the previous one.
 */
export function getPriorityBetween(
	previousPriority: number | undefined,
	nextPriority: number | undefined
) {
	const lowerPriority = previousPriority ?? 0;

	if (nextPriority === undefined) {
		return lowerPriority + PRIORITY_STEP;
	}

	const priority = Math.floor((lowerPriority + nextPriority) / 2);

	return priority > lowerPriority ? priority : null;
}

/**
 * Returns the entries in the same order, with priorities one step apart.
 */
export function getSpacedPriorities(listTypeEntries: ListTypeEntry[]) {
	return listTypeEntries.map((listTypeEntry, index) => ({
		...listTypeEntry,
		priority: (index + 1) * PRIORITY_STEP,
	}));
}

export function moveListTypeEntry(
	listTypeEntries: ListTypeEntry[],
	fromIndex: number,
	toIndex: number
) {
	const movedListTypeEntries = [...listTypeEntries];

	const [listTypeEntry] = movedListTypeEntries.splice(fromIndex, 1);

	movedListTypeEntries.splice(toIndex, 0, listTypeEntry);

	return movedListTypeEntries;
}

/**
 * Sorts the entries by name in the current language, with numbers in natural
 * order, so 2 comes before 10.
 */
export function sortByName(listTypeEntries: ListTypeEntry[]) {
	const collator = new Intl.Collator(
		Liferay.ThemeDisplay.getBCP47LanguageId(),
		{numeric: true, sensitivity: 'base'}
	);

	return [...listTypeEntries].sort((listTypeEntry1, listTypeEntry2) =>
		collator.compare(listTypeEntry1.name, listTypeEntry2.name)
	);
}

export function sortByPriority(listTypeEntries: ListTypeEntry[]) {
	return [...listTypeEntries].sort(
		(listTypeEntry1, listTypeEntry2) =>
			(listTypeEntry1.priority ?? 0) - (listTypeEntry2.priority ?? 0) ||
			listTypeEntry1.id - listTypeEntry2.id
	);
}
