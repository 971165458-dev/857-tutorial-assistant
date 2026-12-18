import { create } from 'zustand'

type Image = { type: 'url'; url: string } | { type: 'file'; id: string; previewUrl: string }
type Draft = { title: string; md: string; fileFormat: 'md' }
type State = {
    form: Draft
    cover: Image | undefined
    images: Image[]
    updateForm: (value: Partial<Draft>) => void
    addFiles: (files: File[]) => Promise<Image[]>
}

export async function readImage(file: File): Promise<string> {
    if (file.size > 1024 * 1024 || !/^image\/(png|jpeg|webp|gif)$/.test(file.type)) {
        throw new Error('请选择 1 MB 以内的 PNG、JPEG、WebP 或 GIF 图片')
    }
    return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = reject
        reader.readAsDataURL(file)
    })
}

export const useWriteStore = create<State>(set => ({
    form: { title: '', md: '', fileFormat: 'md' },
    cover: undefined,
    images: [],
    updateForm: value => set(state => ({ form: { ...state.form, ...value } })),
    addFiles: async files => Promise.all(files.map(async file => ({ type: 'url', url: await readImage(file) } as const))),
}))
