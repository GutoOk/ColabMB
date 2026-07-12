import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'

// Identificador permanente por bloco (docs/document-engine.md §2.2).
// Todo bloco de topo recebe um UUID na criação; o id sobrevive a edições e movimentações.
const BLOCK_TYPES = ['paragraph', 'heading', 'blockquote', 'bulletList', 'orderedList', 'codeBlock', 'horizontalRule']

export const BlockId = Extension.create({
  name: 'blockId',

  addGlobalAttributes() {
    return [{
      types: BLOCK_TYPES,
      attributes: {
        blockId: {
          default: null,
          parseHTML: el => el.getAttribute('data-block-id'),
          renderHTML: attrs => (attrs.blockId ? { 'data-block-id': attrs.blockId } : {}),
        },
        protection: {
          default: null,
          parseHTML: el => el.getAttribute('data-protected'),
          renderHTML: attrs => (attrs.protection && attrs.protection !== 'free' ? { 'data-protected': attrs.protection } : {}),
        },
      },
    }]
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('blockIdAssign'),
        appendTransaction: (_trs, _oldState, state) => {
          const tr = state.tr
          const seen = new Set<string>()
          let changed = false
          state.doc.forEach((node, pos) => {
            if (!node.isBlock) return
            let id: string | null = node.attrs.blockId
            if (!id || seen.has(id)) {
              id = crypto.randomUUID()
              tr.setNodeMarkup(pos, undefined, { ...node.attrs, blockId: id })
              changed = true
            }
            seen.add(id)
          })
          return changed ? tr : undefined
        },
      }),
    ]
  },
})
