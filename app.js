const chalk = require("chalk");
const express = require("express");
const app = express();

const path = require("path");
const morgan = require("morgan");
const cookieparser = require("cookie-parser");
const session = require("express-session");

const Feed = require("./models/feed");
const User = require("./models/user");

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use("/css", express.static(path.join(__dirname, "public", "css")));
app.use("/js", express.static(path.join(__dirname, "public", "js")));
app.use(morgan("common"));
app.use(cookieparser());
app.use(
    session({
        secret: "mySecretKey",
        resave: false,
        saveUninitialized: false,
        cookie: {
            maxAge: 1000 * 60 * 5
        }, //5 minutes
    })
);
app.use(express.urlencoded({ extended: true }));

const mongoose = require("mongoose");
mongoose
    .connect("mongodb://localhost:27017/my_first_db")
    .then(() => console.log(chalk.bgHex("#b2ebf2").black.bold(" MongoDB Connected ")))
    .catch((err) => console.error("MongoDB Connection Error:", err));

app.get("/test", (req, res) => {
    res.render("test", {testFirst: "Tom", testSecond: "Bob"});
});

const bcrypt = require("bcrypt");
app.post("/login", async (req, res) => {
    const { username, password } = req.body;
    try {
    const user = await User.findOne({ username });

    if (!user || !(await bcrypt.compare(password, user.password))) {
        return res.send("Invalid username or password!");
    }

    req.session.username = user.username;
    res.redirect("/posts");

    } catch (err) {
    console.error("Error during login:", err);
    res.status(500).send("Error during login");
    }
});

app.get("logout", (req, res) => {
    
})


/*app.get("/set", (req, res) => {
    res.cookie("username", "John", { maxAge: 60000 });
    res.cookie("aaa", "bbb", { maxAge: 60000 });
    res.send("Cookie set!");
});*/

app.get("/login", (req, res) => {
    req.session.username = "john";
    req.session.aaa = "bbb";
    res.send("Login success! Session saved")
})

app.get("/profile", (req, res) => {
    console.log(req.session.username);
    if(req.session.username){
        res.send(`Hello ${req.session.username}`);
    } else {
        res.send("Please Login first");
    }
});

app.get("/logout", (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            return res.send("Error logging out");
        }
        res.clearCookie("connect.sid");
        res.redirect("/");
    });
   
})

app.get("/", (req, res) =>{
    //res.sendFile(path.join(__dirname, "public", "index.html"));
    res.render("index", { username: req.session.username });
    //res.sendFile("C:\Users\mario\OneDrive\Escritorio\SubEscritorio\Trabajos_TEC\K-Labs\DesarrolloWeb_Backend\Clase2\mini-sns\public\index.html");
});

app.get("/posts", async (req, res) =>{
    
    /*const posts = [
        { username: "Tom", content: "hello wrold"},
        { username: "Alice", content: "hello wrold"},
        { username: "Wendy", content: "hello wrold"},
        { username: "Bob", content: "hello wrold"},
    ];*/

    if (!req.session.username) {
        res.clearCookie("connect.sid");
        res.redirect("/");
    }

    try {
        const user = await User.findOne({ username: req.session.username });

        const feeds = await Feed.find({
            // Incluir publicaciones donde el 'author' sea uno de los amigos del usuario
            // o el propio nombre de usuario (el propio autor).
            author: { $in: [...user.friends, user.username] },
        }).sort({
            // Ordenar por fecha de creación de forma descendente (-1)
            createdAt: -1,
        });

        const posts = feeds.map((feed) => ({
            ...feed.toObject(),
            isLiked: feed.likes.includes(req.session.username),
        }));

        // 4. Renderizar la vista "posts", pasando las publicaciones obtenidas
        res.render("posts", { posts });

    } catch (error) {
        // Manejo de errores (p. ej., problemas de conexión a la base de datos)
        console.error("Error loading posts", error);
        res.status(500).send("Error loading posts");
    }

    

   
        
});

app.get("/write", (req, res) =>{
    
    if (req.session.username) {
        res.render("write")
        //res.sendFile(path.join(__dirname, "public", "write.html"));
    } else {
        res.clearCookie("connect.sid");
        res.redirect("/");
    }
});

app.post("/write", (req, res) => {
    const { content } = req.body;

    if (!req.session.username) {
        return res.redirect("/");
    }

    const newFeed = new Feed({
        content,
        author : req.session.username,
    });

    newFeed
    .save()
    .then(() => {
        console.log("Test feed saved")
        res.redirect("/posts");
    })
    .catch((err) => {
        console.error("", err)
        res.status(500).send("Error saving feed");
    });
});

app.get("/register", (req, res) => {
    res.render("register");
});

app.post("/register", async (req, res) => {
    const { username, password, name } = req.body;
    
    try {
        const existingUser = await User.findOne({ username });

        if (existingUser) {
            return res.send("Username already exists!");
        }
        const newUser = new User({ username, password, name});
        await newUser.save();

        res.redirect("/");
    } catch (error) {
        console.error("Error during registration:", error);
        res.status(500).send("Error during registration");
    }
});


app.get("/friends/list", async (req, res) => {
    if (!req.session.username) {
        return res.redirect("/");
    }
    try {
        const user = await User.findOne({ username: req.session.username });
        res.render("friends", { friends: user.friends, findedfriends: [] });

    } catch (err) {
    console.error("Error fetching friends list:", err);
    res.status(500).send("Error fetching friends list");
    }
});

app.post("/friends/search", async (req, res) => {
  const { friendUsername } = req.body;

  // 1. Verificar si el usuario ha iniciado sesión
  if (!req.session.username) {
    return res.redirect("/");
  }

  try {
    // 2. Buscar al usuario que está logueado (para obtener su lista de amigos)
    const user = await User.findOne({ username: req.session.username });

    // 3. Buscar usuarios que coincidan con el término de búsqueda,
    //    excluyendo a los amigos ya agregados y al propio usuario.
    const findedfriends = await User.find({
      $and: [
        // a) Coincidencia: El nombre de usuario incluye el término de búsqueda
        //    $regex y $options:"i" permiten una búsqueda parcial insensible a mayúsculas/minúsculas.
        { username: { $regex: friendUsername, $options: "i" } },

        // b) Exclusión: El nombre de usuario NO está en la lista de amigos del usuario
        //    ni es el propio nombre de usuario del usuario logueado.
        { username: { $nin: [...user.friends, user.username] } },
      ],
    });

    // 4. Renderizar la vista, pasando la lista de amigos actual y los resultados de la búsqueda
    res.render("friends", { friends: user.friends, findedfriends });

  } catch (err) {
    // Manejo de errores (p. ej., problemas de conexión a la base de datos)
    console.error("Error searching for friends:", err);
    res.status(500).send("Error searching for friends");
  }
});


app.post("/friends/add", async (req, res) => {
  const { friendUsername } = req.body;

  // 1. Verificar si el usuario ha iniciado sesión
  if (!req.session.username) {
    return res.redirect("/");
  }

  try {
    // 2. Buscar al usuario logueado y al usuario que se desea añadir
    const user = await User.findOne({ username: req.session.username });
    const friend = await User.findOne({ username: friendUsername });

    // 3. Verificar si el amigo existe
    if (!friend) {
      return res.send("User not found!");
    }

    // 4. Verificar si ya son amigos
    if (user.friends.includes(friend.username)) {
      return res.send("Already friends!");
    }

    // 5. Agregar el nuevo amigo a la lista y guardar el usuario
    user.friends.push(friend.username);
    await user.save();

    // 6. Redirigir a la lista de amigos actualizada
    res.redirect("/friends/list");

  } catch (err) {
    // Manejo de errores
    console.error("Error adding friend:", err);
    res.status(500).send("Error adding friend");
  }
});


app.post("/post/:uuid/like", async (req, res) => {
    if (!req.session.username) {
        return res.status(401).send("Unauthorized");
    }
    try {
        const feed = await Feed.findOne({ uuid: req.params.uuid });

        if (!feed) {
            return res.status(404).send("Feed not found");
        }

        if (feed.likes.includes(username)) {
            feed.likes = feed.likes.filter((user) => user !== username);
        } else {
            feed.likes.push(username);
        }

        await feed.save();

        res.json({ likesCount: feed.likes.length });
        
    } catch (err) {
      console.error("Error toggling like:", err);
      res.status(500).send("Error toggling like");
    }
});


/*const sampleFeed = new Feed({
    content:"This is my first SNS feed!",
    author:"TEST_USER",
});
sampleFeed
    .save()
    .then(() => console.log("Test fed saved"))
    .catch((err) => console.error("Error:", err));*/


app.listen(3000, () =>{
    console.log(
        chalk.bgHex("#ff69b4").white.bold(" EXPRESS SERVER STARTED ")
    );
    console.log(
        chalk.green("Running at: ") +chalk.cyan("http://localhost:3000")
    );
        console.log(chalk.gray("Press Ctrl+C to stop the server."));
});