// This program will use a function to load in post data, 
// a function to search for a specific post based off a string, 
// and a function to search for a specific user based off a string

var fs = require('fs')

function loadPostData(){
    // Load in json file
    const filename = 'posts.json'
    try{
        var fd = fs.readFile(filename, 'utf8')
        var postData = JSON.parse(fd)

    }catch(error){
        console.error('Error reading file:', error)
    }

    // convert into object list
}

function searchByUserName(username, postData){
    console.log("function called")
    var usersPostData = [];
    for(var i = 0; i < postData.length; i++){
        var currentPost = postData[i]
        var postCreator = currentPost.creator
        if(postCreator.toLowerCase().includes(username.toLowerCase())){
            usersPostData.push(currentPost)
        }
    }
    return usersPostData
}

function searchByPostName(postname, postData){
    var usersPostData = [];
    for(var i = 0; i < postData.length; i++){
        var currentPost = postData[i]
        var currentName = currentPost.name
        if(currentName.toLowerCase().includes(postname.toLowerCase())){
            usersPostData.push(currentName)
        }
    }
    return usersPostData
}

function listNames(postData, nameType){
    var nameList = {}
    for(var i = 0; i<postData.length; i++){
        var currentName = postData[i][nameType]
        if(currentName in nameList){
            nameList[currentName]++
        }else{
            nameList[currentName] = 1
        }
    }
    return nameList
}