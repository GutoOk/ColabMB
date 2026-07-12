import { Extension } from '@tiptap/core'

// Fonte e tamanho por seleção, via marca textStyle (junto com Color oficial)
declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    textStyleExtra: {
      setFontSize: (size: string) => ReturnType
      unsetFontSize: () => ReturnType
      setFontFamily: (family: string) => ReturnType
      unsetFontFamily: () => ReturnType
    }
  }
}

export const TextStyleExtra = Extension.create({
  name: 'textStyleExtra',

  addGlobalAttributes() {
    return [{
      types: ['textStyle'],
      attributes: {
        fontSize: {
          default: null,
          parseHTML: el => el.style.fontSize || null,
          renderHTML: attrs => (attrs.fontSize ? { style: `font-size: ${attrs.fontSize}` } : {}),
        },
        fontFamily: {
          default: null,
          parseHTML: el => el.style.fontFamily || null,
          renderHTML: attrs => (attrs.fontFamily ? { style: `font-family: ${attrs.fontFamily}` } : {}),
        },
      },
    }]
  },

  addCommands() {
    return {
      setFontSize: (size: string) => ({ chain }) =>
        chain().setMark('textStyle', { fontSize: size }).run(),
      unsetFontSize: () => ({ chain }) =>
        chain().setMark('textStyle', { fontSize: null }).removeEmptyTextStyle().run(),
      setFontFamily: (family: string) => ({ chain }) =>
        chain().setMark('textStyle', { fontFamily: family }).run(),
      unsetFontFamily: () => ({ chain }) =>
        chain().setMark('textStyle', { fontFamily: null }).removeEmptyTextStyle().run(),
    }
  },
})
