<template>
  <!-- Logged out there's no header or footer, so the login page's full-screen background is used. -->
  <div :class="authStore.isLoggedIn ? 'flex justify-center py-10' : 'login-shell'">
    <div class="login-card text-center">
      <h1 class="text-lg font-semibold text-gray-900">Page not found</h1>
      <p class="text-sm text-gray-500 mt-2 mb-5">This page doesn't exist or may have moved.</p>
      <RouterLink
        :to="{ name: authStore.isLoggedIn ? 'dashboard' : 'login' }"
        class="block w-full bg-teal-600 text-white rounded-lg py-2.5 text-sm font-medium hover:bg-teal-700 transition"
      >{{ authStore.isLoggedIn ? "Go to Dashboard" : "Go to Login" }}</RouterLink>
    </div>
  </div>
</template>

<script setup>
import { useAuthStore } from "../stores/auth";

const authStore = useAuthStore();
</script>
