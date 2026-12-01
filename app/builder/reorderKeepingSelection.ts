import type { useGetPuck } from '@measured/puck'

type GetPuck = ReturnType<typeof useGetPuck>

// Moves a block or element one place within its list. Puck remembers the selection by
// position, so without the second step the Fields panel would switch to the neighbour that
// moved into the old place, and typing would edit the wrong one.
export function reorderKeepingSelection(getPuck: GetPuck, componentId: string, direction: -1 | 1) {
  const { dispatch, getSelectorForId, getItemBySelector, selectedItem } = getPuck()
  const from = getSelectorForId(componentId)
  if (!from) return
  const destinationIndex = from.index + direction
  if (!getItemBySelector({ index: destinationIndex, zone: from.zone })) return
  const selectedId = selectedItem?.props.id
  dispatch({ type: 'reorder', sourceIndex: from.index, destinationIndex, destinationZone: from.zone as string })
  const selected = selectedId ? getPuck().getSelectorForId(selectedId) : undefined
  if (selected) dispatch({ type: 'setUi', ui: { itemSelector: selected } })
}
