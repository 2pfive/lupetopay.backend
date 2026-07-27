"use strict";
fetch("http://localhost:3000/api/v1/auth/client/login", {
    method: "POST",
    body: null
})
    .then(res => res.json())
    .then(data => console.log("data", data))
    .catch(error => console.log("erreur", error));
