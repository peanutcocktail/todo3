module.exports = {
  run: [
    {
      when: "{{exists('.git')}}",
      method: "shell.run",
      params: {
        message: ["git pull"]
      }
    },
    {
      method: "shell.run",
      params: {
        path: "app",
        message: ["npm install"]
      }
    }
  ]
}
