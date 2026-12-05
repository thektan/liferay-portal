/**
 * SPDX-FileCopyrightText: (c) 2026 Liferay, Inc. https://liferay.com
 * SPDX-License-Identifier: LGPL-2.1-or-later OR LicenseRef-Liferay-DXP-EULA-2.0.0-2023-06
 */

import ClayButton from '@clayui/button';
import {API, openToast} from '@liferay/object-js-components-web';
import {
	IOrderableTableAction,
	OrderableTable,
} from 'frontend-js-components-web';
import React, {useState} from 'react';

import {IModalState} from './ListTypeEntriesModal';
import {
	fixLocaleKeys,
	getMovedIndex,
	getPriorityBetween,
	getSpacedPriorities,
	moveListTypeEntry,
	sortByName,
	sortByPriority,
} from './utils';

import './OrderableListTypeTable.scss';

interface IProps {
	listTypeDefinitionId: number;
	readOnly: boolean;
	setValues: (values: Partial<ListTypeDefinition>) => void;
	values: Partial<ListTypeDefinition>;
}

/**
 * Returns a function that runs saves one at a time, in the order they were
 * requested, so each save starts from the priorities the previous one stored.
 */
function createSaveQueue() {
	let queue: Promise<unknown> = Promise.resolve();

	return (
		save: () => Promise<unknown>,
		onError: (error: unknown) => Promise<void>
	) => {
		queue = queue.then(save).catch(onError);
	};
}

/**
 * Lists the picklist items in their stored order, and saves each move or
 * sort right away by updating the priority of the items.
 */
export default function OrderableListTypeTable({
	listTypeDefinitionId,
	readOnly,
	setValues,
	values,
}: IProps) {
	const [enqueue] = useState(createSaveQueue);
	const [listTypeEntries, setListTypeEntries] = useState(() =>
		sortByPriority(values.listTypeEntries ?? [])
	);

	const getIndex = (listTypeEntry: ListTypeEntry) =>
		listTypeEntries.findIndex(({id}) => id === listTypeEntry.id);

	const openListTypeEntriesModal = (modalProps: IModalState) => {
		Liferay.Util.getOpener().Liferay.fire('openListTypeEntriesModal', {
			...modalProps,
			pickListId: listTypeDefinitionId,
			reloadIframeWindow: window.location.reload.bind(window.location),
		});
	};

	const openAddModal = () =>
		openListTypeEntriesModal({
			header: Liferay.Language.get('new-item'),
			modalType: 'add',
		});

	const openDeleteModal = (listTypeEntry: ListTypeEntry) =>
		Liferay.Util.getOpener().Liferay.fire('openModalDeleteListType', {
			header: Liferay.Language.get('delete-item'),
			itemKey: listTypeEntry.key,
			listTypeEntryId: listTypeEntry.id,
			reloadIframeWindow: window.location.reload.bind(window.location),
			setValues,
			values,
		});

	const openEditModal = (listTypeEntry: ListTypeEntry) =>
		openListTypeEntriesModal({
			header: Liferay.Language.get('edit-item'),
			itemExternalReferenceCode: listTypeEntry.externalReferenceCode,
			itemId: listTypeEntry.id,
			itemKey: listTypeEntry.key,
			modalType: 'edit',
			name_i18n: listTypeEntry.name_i18n,
			readOnly,
			system: listTypeEntry.system,
		});

	const reloadListTypeEntries = async () => {
		const listTypeDefinition =
			await API.getListTypeDefinition(listTypeDefinitionId);

		setListTypeEntries(
			sortByPriority(
				listTypeDefinition.listTypeEntries.map((listTypeEntry) => ({
					...listTypeEntry,
					name_i18n: fixLocaleKeys(listTypeEntry.name_i18n),
				}))
			)
		);
	};

	const enqueueSave = (save: () => Promise<unknown>) =>
		enqueue(save, async (error) => {
			openToast({message: (error as Error).message, type: 'danger'});

			await reloadListTypeEntries();
		});

	/**
	 * Saves the priority of every item in one request. Saving a picklist
	 * deletes the items missing from the request, so this starts from the
	 * stored items instead of the ones on the page.
	 */
	const savePriorities = async (spacedListTypeEntries: ListTypeEntry[]) => {
		const listTypeDefinition =
			await API.getListTypeDefinition(listTypeDefinitionId);

		const priorities = new Map(
			spacedListTypeEntries.map(({id, priority}) => [id, priority])
		);

		await API.putListTypeDefinition({
			externalReferenceCode: listTypeDefinition.externalReferenceCode,
			id: listTypeDefinitionId,
			listTypeEntries: listTypeDefinition.listTypeEntries.map(
				(listTypeEntry) => ({
					...listTypeEntry,
					name_i18n: fixLocaleKeys(listTypeEntry.name_i18n),
					priority: priorities.get(listTypeEntry.id),
				})
			),
			name_i18n: fixLocaleKeys(listTypeDefinition.name_i18n),
		});
	};

	const reorder = (orderedListTypeEntries: ListTypeEntry[]) => {
		const movedIndex = getMovedIndex(
			listTypeEntries,
			orderedListTypeEntries
		);

		if (movedIndex === -1) {
			return;
		}

		const priority = getPriorityBetween(
			orderedListTypeEntries[movedIndex - 1]?.priority,
			orderedListTypeEntries[movedIndex + 1]?.priority
		);

		if (priority === null) {
			const spacedListTypeEntries = getSpacedPriorities(
				orderedListTypeEntries
			);

			setListTypeEntries(spacedListTypeEntries);

			enqueueSave(() => savePriorities(spacedListTypeEntries));

			return;
		}

		const movedListTypeEntry = {
			...orderedListTypeEntries[movedIndex],
			priority,
		};

		const nextListTypeEntries = [...orderedListTypeEntries];

		nextListTypeEntries[movedIndex] = movedListTypeEntry;

		setListTypeEntries(nextListTypeEntries);

		enqueueSave(() => API.putListTypeEntry(movedListTypeEntry));
	};

	const moveTo = (listTypeEntry: ListTypeEntry, toIndex: number) =>
		reorder(
			moveListTypeEntry(listTypeEntries, getIndex(listTypeEntry), toIndex)
		);

	const sortListTypeEntriesByName = () => {
		const spacedListTypeEntries = getSpacedPriorities(
			sortByName(listTypeEntries)
		);

		setListTypeEntries(spacedListTypeEntries);

		enqueueSave(() => savePriorities(spacedListTypeEntries));
	};

	const actions: Array<IOrderableTableAction<ListTypeEntry>> = [
		{
			icon: 'view',
			label: Liferay.Language.get('view'),
			onClick: ({item}) => openEditModal(item),
		},
	];

	if (!readOnly) {
		actions.push(
			{
				isVisible: ({item}) => getIndex(item) > 0,
				icon: 'order-arrow-up',
				label: Liferay.Language.get('move-to-top'),
				onClick: ({item}) => moveTo(item, 0),
			},
			{
				isVisible: ({item}) => getIndex(item) > 0,
				icon: 'angle-up',
				label: Liferay.Language.get('move-up'),
				onClick: ({item}) => moveTo(item, getIndex(item) - 1),
			},
			{
				isVisible: ({item}) =>
					getIndex(item) < listTypeEntries.length - 1,
				icon: 'angle-down',
				label: Liferay.Language.get('move-down'),
				onClick: ({item}) => moveTo(item, getIndex(item) + 1),
			},
			{
				isVisible: ({item}) =>
					getIndex(item) < listTypeEntries.length - 1,
				icon: 'order-arrow-down',
				label: Liferay.Language.get('move-to-bottom'),
				onClick: ({item}) => moveTo(item, listTypeEntries.length - 1),
			},
			{
				icon: 'trash',
				label: Liferay.Language.get('delete'),
				onClick: ({item}) => openDeleteModal(item),
			}
		);
	}

	return (
		<OrderableTable<ListTypeEntry>
			actions={actions}
			className="lfr-objects__orderable-list-type-table"
			creationMenuItems={
				readOnly
					? undefined
					: [
							{
								label: Liferay.Language.get('add-item'),
								onClick: openAddModal,
							},
						]
			}
			disableDragWhileSearching
			dragDisabledMessage={Liferay.Language.get(
				'dragging-is-off-while-searching.-use-the-actions-menu,-or-clear-the-search'
			)}
			fields={[
				{
					headingTitle: true,
					label: Liferay.Language.get('name'),
					name: 'name',
				},
				{
					label: Liferay.Language.get('key'),
					name: 'key',
				},
				{
					label: Liferay.Language.get('external-reference-code'),
					name: 'externalReferenceCode',
				},
			]}
			getItemId={({id}) => String(id)}
			getItemLabel={({name}) => name}
			isItemMovable={() => !readOnly}
			items={listTypeEntries}
			noItemsDescription={Liferay.Language.get(
				'sorry,-no-results-were-found'
			)}
			noItemsTitle={Liferay.Language.get('no-results-found')}
			onOrderChange={({items}) => reorder(items)}
			onRowClick={({item}) => openEditModal(item)}
			toolbarItems={
				!readOnly &&
				listTypeEntries.length > 1 && (
					<ClayButton
						displayType="secondary"
						onClick={sortListTypeEntriesByName}
						size="sm"
					>
						{Liferay.Util.sub(
							Liferay.Language.get('sort-by-x'),
							Liferay.Language.get('name')
						)}
					</ClayButton>
				)
			}
		/>
	);
}
