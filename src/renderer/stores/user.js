import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export const useUserStore = defineStore('user', () => {
  const user = ref(JSON.parse(localStorage.getItem('user') || 'null'))

  const isLoggedIn = computed(() => !!user.value)
  const displayName = computed(() => user.value?.displayName || '')

  async function login(username, password) {
    const result = await window.electronAPI.login(username, password)
    if (result.success) {
      user.value = result.user
      localStorage.setItem('user', JSON.stringify(result.user))
    }
    return result
  }

  async function register(username, password, displayName) {
    return await window.electronAPI.register(username, password, displayName)
  }

  function logout() {
    user.value = null
    localStorage.removeItem('user')
    window.electronAPI.logout()
  }

  return { user, isLoggedIn, displayName, login, register, logout }
})
