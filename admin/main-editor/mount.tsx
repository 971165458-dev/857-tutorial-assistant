import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { TutorialEditor } from './components/tutorial-editor'
import { readImage, useWriteStore } from './stores/write-store'

type Article = { title: string; md: string; cover: string; description: string }
type Options = Article & { onSave: (article: Article) => void; onChange: () => void; resolveMedia: (url: string) => string }

function ArticleEditor({ options }: { options: Options }) {
    const [revision, setRevision] = useState(0)
    const [description, setDescription] = useState(options.description)
    const [cover, setCover] = useState(options.cover)
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)

    function changeCover(url: string) {
        setCover(url)
        useWriteStore.setState({ cover: url ? { type: 'url', url: options.resolveMedia(url) } : undefined })
        options.onChange()
    }

    async function importFile(file: File | undefined, type: 'cover' | 'markdown') {
        if (!file) return
        setLoading(true)
        setError('')
        try {
            if (type === 'cover') changeCover(await readImage(file))
            else {
                useWriteStore.getState().updateForm({ md: await file.text() })
                setRevision(value => value + 1)
            }
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : '无法读取所选文件')
        } finally {
            setLoading(false)
        }
    }

    return (
        <TutorialEditor key={revision} saving={loading} saveLabel="保留草稿"
            resolveMedia={options.resolveMedia}
            onSave={() => {
                const { form } = useWriteStore.getState()
                options.onSave({ title: form.title, md: form.md, cover, description })
            }}
            settings={
                <details className="rounded-xl border border-base-300 bg-base-100 p-3">
                    <summary className="cursor-pointer text-sm font-semibold">文章设置</summary>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <label className="grid gap-1 text-sm">海报地址
                            <input className="input input-bordered input-sm w-full" value={cover}
                                onChange={event => changeCover(event.target.value.trim())} />
                        </label>
                        <label className="grid gap-1 text-sm">上传海报
                            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif"
                                onChange={event => void importFile(event.target.files?.[0], 'cover')} />
                        </label>
                        <label className="grid gap-1 text-sm">文章简介
                            <input className="input input-bordered input-sm w-full" value={description}
                                onChange={event => { setDescription(event.target.value); options.onChange() }} />
                        </label>
                        <label className="grid gap-1 text-sm">导入 Markdown
                            <input type="file" accept=".md,.mdx"
                                onChange={event => void importFile(event.target.files?.[0], 'markdown')} />
                        </label>
                    </div>
                    {error && <p role="status" className="mt-2 text-error">{error}</p>}
                </details>
            } />
    )
}

Object.assign(window, {
    mountMainTutorialEditor(container: HTMLElement, options: Options) {
        useWriteStore.setState({
            form: { title: options.title, md: options.md, fileFormat: 'md' },
            images: [],
            cover: options.cover ? { type: 'url', url: options.resolveMedia(options.cover) } : undefined,
        })
        const unsubscribe = useWriteStore.subscribe((next, previous) => {
            if (next.form !== previous.form) options.onChange()
        })
        const root = createRoot(container)
        root.render(<ArticleEditor options={options} />)
        return () => { unsubscribe(); root.unmount() }
    },
})
