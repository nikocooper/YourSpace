/*
  This file runs the website, serves the html files for various pages, and handles user login info.
*/
var express = require("express")
var path = require("path")
var app = express()
var crypto = require("crypto")
var fs = require("fs")
var url = require('url')

var session = require('express-session')
app.use(session({
    secret: 'Secret',
    resave: false,
    saveUninitialized: false
}))

var htmls = path.join(__dirname, 'htmls')
var USERS_FILE = path.join(__dirname, 'all_users.txt')
var PICS_DIR = path.join(__dirname, 'pics')
var POSTS_FILE = path.join(__dirname, 'posts.json')


app.use(express.json({ limit: '20mb' }))

var listUsers = []

// make a list of all the users from the USERS_FILE filepath
function readInUsers() {
    try {
        var read = fs.readFileSync(USERS_FILE, 'utf8')
        return read.split(/\r?\n/).filter(Boolean).map(line => {
            var parts = line.split(',')
            return { username: parts[0], password: parts[1], usertype: parts[2] }
        })
    } catch (err) {
        console.log(err)
        return []
    }
}

// helper functions for validation
function validLogin(username, password) {
    return listUsers.some(user => user.username == username && user.password == password)
}


function isAdmin(username) {
    return listUsers.some(user => user.username == username && user.usertype == "admin")
}

function requireLogin(req, res, next) {
    if (!req.session.username) return res.status(401).send('Please log in.')
    next()
}

app.get("/style.css", (req, res) => res.sendFile(path.join(htmls, 'style.css')))
app.get("/project_source.js", (req, res) => res.sendFile(path.join(htmls, 'project_source.js')))

// Serve the website pages. Different pages are served for different user types
app.get(["/", "/home"], (req, res) => {
    var username = req.session.username
    if (username == null) res.sendFile(path.join(htmls, 'home.html'))
    else if (isAdmin(username)) res.sendFile(path.join(htmls, 'home_admin.html'))
    else res.sendFile(path.join(htmls, 'home_poster.html'))
})

//serve the posts page
app.get("/posts", requireLogin, (req, res) => {
    if (isAdmin(req.session.username)) res.sendFile(path.join(htmls, 'posts_admin.html'))
    else res.sendFile(path.join(htmls, 'posts.html'))
})

//read in image metadata from posts.JSON
app.get('/api/posts', requireLogin, (req, res) => {
    try {
        var posts = JSON.parse(fs.readFileSync(POSTS_FILE, 'utf8'))
        posts.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        res.json(posts)
    } catch (err) {
        console.error(err)
        res.status(500).json({ error: 'Could not read posts.' })
    }
})

// read in image from pics directory
app.get('/pics/:filename', requireLogin, (req, res) => {
    var filename = path.basename(req.params.filename)
    res.sendFile(path.join(PICS_DIR, filename), err => {
        if (err && !res.headersSent) res.status(err.statusCode || 404).send('Image not found.')
    })
})

// submits a post
app.post('/save', requireLogin, (req, res) => {
    // collect image from canvas and validate that it has a name
    var postName = (req.body.filename || '').trim()
    var image = req.body.image
    if (!postName || !image) return res.status(400).send('Invalid post name or image.')
    //ensure the post is valid
    var safeName = postName.replace(/[^a-zA-Z0-9_-]/g, '_') 
    if (!safeName) return res.status(400).send('Invalid post name.')
    if (typeof image !== 'string' || !image.startsWith('data:image/png;base64,'))
        return res.status(400).send('Expected a PNG image.')

    //save image in the pics directory
    var imageFilename = safeName + '.png'
    var imagePath = path.join(PICS_DIR, imageFilename)
    var buffer = Buffer.from(image.replace(/^data:image\/png;base64,/, ''), 'base64')
    // save image asynchronously
    fs.writeFile(imagePath, buffer, err => {
        if (err) {
            console.error(err)
            return res.status(500).send('Error saving image.')
        }
        // save metadata in posts.JSON
        var newPost = {
            name: postName,
            filename: imageFilename,
            imagePath: '/pics/' + imageFilename,
            creator: req.session.username,
            createdAt: new Date().toISOString()
        }
        fs.readFile(POSTS_FILE, 'utf8', (readErr, data) => {
            if (readErr) return res.status(500).send('Could not read posts.json.')
            var posts
            try { posts = JSON.parse(data) }
            catch (parseErr) { return res.status(500).send('posts.json contains invalid JSON.') }
            if (!Array.isArray(posts)) return res.status(500).send('posts.json must contain a JSON array.')
            posts.unshift(newPost)
            fs.writeFile(POSTS_FILE, JSON.stringify(posts, null, 2), writeErr => {
                if (writeErr) return res.status(500).send('Could not update posts.json.')
                res.send('Post saved successfully!')
            })
        })
    })
})

// serve the create user page
app.get("/create", (req, res) => res.sendFile(path.join(htmls, "create.html")))
app.post("/create_user_action", express.urlencoded({ extended: false }), (req, res) => {
    var hash = crypto.createHash('sha256')
    var hashed_password = hash.update(req.body.password).digest('hex')
    listUsers.push({ username: req.body.username, password: hashed_password, usertype: req.body.usertype })
    try {
        fs.appendFileSync(USERS_FILE, `${req.body.username},${hashed_password},${req.body.usertype}\n`, 'utf8')
    } catch (err) { console.log(err) }
    res.sendFile(path.join(htmls, "creation_action.html"))
})

//serves the login page
app.get("/login", (req, res) => res.sendFile(path.join(htmls, "login.html")))
app.post("/lgn_action", express.urlencoded({ extended: false }), (req, res) => {
    var hash = crypto.createHash('sha256')
    var hashed_password = hash.update(req.body.password).digest('hex')
    if (validLogin(req.body.username, hashed_password)) {
        req.session.username = req.body.username
        res.sendFile(path.join(htmls, "login_action.html"))
    } else res.sendFile(path.join(htmls, "failed_login_action.html"))
})

app.post("/removePost", express.json(), (req,res) => {
    // goes through JSON file, parses objects, iterates and removes the desired post metadat
    var data = fs.readFileSync("posts.json","utf8")
    var posts = JSON.parse(data)
    for (var i = 0; i < posts.length; i++){
        if (posts[i].createdAt == req.body.createdAt){
            posts.splice(i,1)
            break
        }
    }
    // writes back the objects into the JSON file
    fs.writeFileSync("posts.json",JSON.stringify(posts,null,2),"utf8")
    var imgPath = path.join(__dirname,"pics",req.body.filename)
    // removes png from pic directory
    fs.unlink(imgPath, function(err){
        if (err){
            console.log(err)
            res.json({success:false})
        }
    res.json({success:true})
    })
})

app.get("/search", (req, res) => {
    var parsedURL = url.parse(req.url, true)
    var query = parsedURL.query

    if(query.searchby == 'username'){
        var usersearch = query.search
        req.session.searchterm = usersearch
        res.sendFile(path.join(htmls, "search_user.html"))
    }else{
        var postsearch = query.search
        req.session.searchterm = postsearch
        res.sendFile(path.join(htmls, "search_postname.html"))
    }

})

app.get("/searchterm", (req, res) =>{
    const searchterm = req.session.searchterm
    res.send(searchterm)
})

app.listen(8080, () => {
    console.log("server started...")
    listUsers = readInUsers()
})
