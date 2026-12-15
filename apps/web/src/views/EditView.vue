<script>
import { getResourcesApi, updateResourcesApi } from '@/resource'

export default {
  data() {
    return {
      key: '',
      value: '',
      numeric: false,
      dialogVisible: false,
    }
  },
  async mounted() {
    try {
      const { data } = await getResourcesApi()
      const row = data.find((item) => item.key === this.$route.query.key)
      if (!row) {
        this.$message.error('Resource no longer exists.')
        return this.goToHome()
      }
      this.key = row.key
      this.numeric = typeof row.value === 'number'
      this.value = String(row.value)
    } catch (error) {
      this.$message.error('Could not load resource.')
    }
  },
  methods: {
    async updateData() {
      const value = this.numeric ? Number(this.value) : this.value
      if (this.numeric && (!this.value.trim() || !Number.isFinite(value))) {
        return this.$message.error('Enter a valid number.')
      }
      try {
        await updateResourcesApi(this.key, { value })
        this.dialogVisible = true
      } catch (error) {
        this.$message.error(error.response?.data?.error || 'Update failed.')
      }
    },
    goToHome() {
      this.$router.push({ name: 'home' })
    },
  },
}
</script>

<template>
  <main class="edit-container p-10 text-right">
    <div class="input-container flex flex-col">
      <el-input class="input-value" v-model="key" size="mini" disabled />
      <el-input class="input-value" v-model="value" size="mini" />
    </div>
    <el-button :disabled="!key" type="primary" @click="updateData"
      >Save</el-button
    >
    <el-dialog class="text-center" :visible.sync="dialogVisible" width="30%">
      <span>Saved successfully</span>
      <span slot="footer" class="dialog-footer">
        <el-button type="primary" @click="goToHome()">Confirm</el-button>
      </span>
    </el-dialog>
  </main>
</template>

<style lang="scss" scoped>
.edit-container {
  .input-container {
    .input-value {
      @apply mb-3;
    }
  }
}
</style>
