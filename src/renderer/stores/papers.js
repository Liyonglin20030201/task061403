import { defineStore } from 'pinia'
import { ref } from 'vue'

export const usePaperStore = defineStore('papers', () => {
  const papers = ref([])
  const total = ref(0)
  const loading = ref(false)
  const currentPage = ref(1)

  async function fetchPapers(options = {}) {
    loading.value = true
    try {
      const result = await window.electronAPI.listPapers({
        page: currentPage.value,
        ...options
      })
      papers.value = result.papers
      total.value = result.total
    } finally {
      loading.value = false
    }
  }

  async function importFiles(filePaths) {
    const result = await window.electronAPI.importPaper(filePaths)
    if (result.success) {
      await fetchPapers()
    }
    return result
  }

  async function deletePaper(id) {
    const result = await window.electronAPI.deletePaper(id)
    if (result.success) {
      await fetchPapers()
    }
    return result
  }

  return { papers, total, loading, currentPage, fetchPapers, importFiles, deletePaper }
})
