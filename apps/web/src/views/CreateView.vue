<script>
import { addResourcesApi, downloadExampleApi } from '@/resource'

export default {
  data() {
    return {
      inputValue: '',

      dialogVisible: false,
      showAlert: false,
    }
  },
  methods: {
    addData() {
      if (!this.isJsonString(this.inputValue)) {
        this.showAlert = true
        return
      }
      let jsonData = JSON.parse(this.inputValue)
      this.showAlert = false
      addResourcesApi(jsonData)
        .then(() => {
          this.dialogVisible = true
        })
        .catch((error) =>
          this.$message.error(error.response?.data?.error || 'Create failed.')
        )
    },
    isJsonString(str) {
      try {
        JSON.parse(str)
        return true
      } catch (error) {
        return false
      }
    },
    downloadExampleFile() {
      downloadExampleApi().then((res) => {
        const url = window.URL.createObjectURL(new Blob([res.data]))
        const link = document.createElement('a')
        link.href = url
        link.setAttribute('download', 'example.xlsx')
        document.body.appendChild(link)
        link.click()
      })
    },
    goToHome() {
      this.$router.push({ name: 'home' })
    },
  },
}
</script>

<template>
  <main class="create-container p-10">
    <div class="flex justify-between">
      <h2 class="mb-1">Create resource</h2>
      <el-button @click="downloadExampleFile" type="primary" size="small"
        >Download XLSX example</el-button
      >
    </div>
    <p class="my-3">
      Enter a key and value. Example
      <code>{"key":"messages.greeting","value":"Hello"}</code>
    </p>
    <el-alert v-if="showAlert" title="Enter valid JSON." type="error">
    </el-alert>
    <div class="input-container flex flex-col my-3">
      <el-input
        class="input-value"
        v-model="inputValue"
        type="textarea"
        :rows="5"
      />
    </div>
    <div class="text-right">
      <el-button type="primary" @click="addData">Save</el-button>
    </div>
    <el-dialog class="text-center" :visible.sync="dialogVisible" width="30%">
      <span>Saved successfully</span>
      <span slot="footer" class="dialog-footer">
        <el-button type="primary" @click="goToHome()">Confirm</el-button>
      </span>
    </el-dialog>
  </main>
</template>
